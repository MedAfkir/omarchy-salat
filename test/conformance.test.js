// Method conformance: for every calculation method, the day of prayers that
// Model returns is compared with a reference over a whole year in twelve
// cities (test/cities.js). The reference is adhan-js, the reference library,
// for the methods it defines; for the others, Aladhan's times, recorded once
// and kept in test/fixtures/aladhan, so that the suite makes no network
// request.
//
// Tolerance: at most one minute apart (both round to the nearest minute, and
// their solar formulas differ by a few seconds, so a time that falls within
// 30 s of a round minute can go either way), and at least 95 % of times
// identical to the minute against adhan-js, 92 % against Aladhan, whose
// coarser computation (aladhanToleranceFor) leaves more times a minute apart:
// adhan-js itself matches it no better, 91.7 % for the same angles. The
// measured differences are symmetric (as many +1 as -1), with no bias; Asr,
// when the sun sinks at a slant, accounts for most of them against adhan-js.
// Borderline nights, where the tolerance widens, stay under 3 % of times
// against adhan-js, 4 % against Aladhan; the Moonsighting Committee, whose
// seasonal rules leave none, is compared for each of its three twilights.

const assert = require("assert")
const fs = require("fs")
const path = require("path")
const adhan = require("adhan")
const { load } = require("./qmljs")

const Model = load("lib/Model.js")

const CITIES = require("./cities")

const M = adhan.CalculationMethod

// The methods adhan-js defines, by Salat's key: their parameters there.
const ADHAN_METHODS = {
  france12: () => {
    const p = M.Other()
    p.fajrAngle = 12
    p.ishaAngle = 12
    return p
  },
  mwl: M.MuslimWorldLeague,
  isna: M.NorthAmerica,
  egypt: M.Egyptian,
  karachi: M.Karachi,
  ummalqura: M.UmmAlQura,
  kuwait: M.Kuwait,
  qatar: M.Qatar,
  dubai: M.Dubai,
  singapore: M.Singapore,
  turkey: M.Turkey,
  moonsighting: M.MoonsightingCommittee,
  tehran: M.Tehran
}

// The methods adhan-js does not define, by Salat's key: Aladhan's times for
// them, one file each (test/fixtures/aladhan/README.md).
const ALADHAN_DIR = path.join(__dirname, "fixtures", "aladhan")
const ALADHAN_FIXTURES = Object.fromEntries(fs.readdirSync(ALADHAN_DIR)
  .filter((file) => file.endsWith(".json"))
  .map((file) => [file.slice(0, -".json".length), JSON.parse(fs.readFileSync(path.join(ALADHAN_DIR, file), "utf8"))]))

const ADHAN_RULES = {
  middleOfTheNight: adhan.HighLatitudeRule.MiddleOfTheNight,
  seventhOfTheNight: adhan.HighLatitudeRule.SeventhOfTheNight,
  twilightAngle: adhan.HighLatitudeRule.TwilightAngle
}

// The twilight Isha follows in the Moonsighting Committee's seasonal rules.
const ADHAN_SHAFAQ = {
  general: adhan.Shafaq.General,
  ahmer: adhan.Shafaq.Ahmer,
  abyad: adhan.Shafaq.Abyad
}

const RAD = Math.PI / 180

// Declination of the sun (degrees) at 0 h UT on a local calendar date, from
// the U.S. Naval Observatory's approximate solar coordinates. It only serves
// to spot borderline nights, so the test computes it itself.
function declination(date) {
  const d = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000 + 2440587.5 - 2451545.0
  const g = (357.529 + 0.98560028 * d) * RAD
  const q = 280.459 + 0.98564736 * d
  const lambda = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD
  const epsilon = (23.439 - 0.00000036 * d) * RAD
  return Math.asin(Math.sin(epsilon) * Math.sin(lambda)) / RAD
}

// How far the sun sinks below the horizon at the middle of the night, in
// degrees, on a date at a latitude.
function lowestDepression(lat, date) {
  return 90 - Math.abs(lat) - Math.sign(lat) * declination(date)
}

// The angle that times Fajr or Isha, null for another time or for Isha timed
// by minutes after Maghrib. angles: the reference's fajrAngle, ishaAngle and
// ishaInterval.
function twilightAngle(key, angles) {
  if (key === "fajr") return angles.fajrAngle
  if (key === "isha" && !(angles.ishaInterval > 0)) return angles.ishaAngle
  return null
}

// When the sun dips barely below the Fajr or Isha angle, the time falls near
// the middle of the night and becomes hypersensitive: a hundredth of a degree
// of declination moves it by several minutes, and the two libraries can settle
// differently between the astronomical time and the safety bound. The
// tolerance therefore follows the margin (in degrees) between the sun's lowest
// depression and the angle:
//   under 0.5°: borderline night, half an hour (Lille or Oslo in summer);
//   under 1.5°: three minutes;
//   beyond, and for every other prayer: one minute.
function toleranceFor(lat, date, key, angles) {
  const angle = twilightAngle(key, angles)
  if (angle === null) return 1
  const margin = Math.abs(lowestDepression(lat, date) - angle)
  if (margin < 0.5) return 30
  if (margin < 1.5) return 3
  return 1
}

// Against Aladhan, the summer nights where the sun sinks less than 3° beyond
// the angle, or does not reach it, also take three minutes: Aladhan works Fajr
// and Isha out in a single step, from the sun's place at a fixed hour of the
// morning or evening rather than at the time found, which near the middle of
// the night, where the sun barely sinks, moves them by a minute or two; and it
// holds them at the middle of a night that ends at the same day's sunrise,
// not the next day's, two minutes apart at Oslo in spring and summer.
function aladhanToleranceFor(lat, date, key, angles) {
  const tolerance = toleranceFor(lat, date, key, angles)
  const angle = twilightAngle(key, angles)
  if (tolerance > 1 || angle === null) return tolerance
  return lowestDepression(lat, date) < angle + 3 ? 3 : 1
}

// The Moonsighting Committee's seasonal rules hold Fajr and Isha well away
// from the middle of the night (a seventh of it in Oslo): no borderline
// night, every time within one minute, whatever the twilight.
const SEASONAL_METHODS = ["moonsighting"]

// adhan-js's reference for a variant: one date in three of 2026, plus
// 1 January 2027 for the change of year, or of the variant's year; in the
// twelve cities, or the variant's; on each date, the six times as Dates by
// key; and how far apart Model may be from it.
function adhanReference(variant) {
  const params = () => {
    const p = ADHAN_METHODS[variant.method]()
    p.madhab = variant.asr === "hanafi" ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi
    p.highLatitudeRule = ADHAN_RULES[variant.highLatitudeRule]
    p.shafaq = ADHAN_SHAFAQ[variant.shafaq]
    return p
  }
  const dates = []
  for (let offset = 0; offset <= 365; offset += 3) dates.push(new Date(variant.year || 2026, 0, 1 + offset))
  const angles = params()
  const seasonal = SEASONAL_METHODS.includes(variant.method)
  return {
    identical: 0.95,
    borderline: 0.03,
    tolerance: (lat, date, key) => seasonal ? 1 : toleranceFor(lat, date, key, angles),
    dates: () => dates,
    times: (city, date) => new adhan.PrayerTimes(new adhan.Coordinates(...(variant.cities || CITIES)[city]), date, params())
  }
}

// "18" → 18, "90 min" → 90
function minutesOrDegrees(text) {
  return Number(String(text).replace(/\s*min$/, ""))
}

// Roughly when each time falls in the place's day, in hours of its mean
// solar time (UTC plus 4 minutes a degree of longitude east).
const USUAL_HOUR = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 15, maghrib: 18, isha: 20 }

// Aladhan's reference for a method: the dates recorded, one in three of
// 2026; on each, the six times as Dates by key; and how far apart Model may
// be from it (aladhanToleranceFor). The times
// were recorded in UTC on a 24-hour clock, for the place's own day: a time
// before midnight UTC east of Greenwich may fall the day before, west of it
// the day after; and Fajr and Isha, held at the middle of the night in
// summer up north, fall on either side of the place's midnight. Each is put
// on the day that brings it within 12 hours of its usual hour.
//
// Asr excepted: Aladhan takes the noon shadow's declination at the hour its
// server answers, not at the day's (asrTime in its PrayerTimes.php reads the
// server's clock), so its Asr moves with the hour of the request, by up to
// four minutes in these cities. Asr does not depend on the method, and none
// of these methods shifts it: it is compared with adhan-js's, as for the
// methods adhan-js defines.
function aladhanReference(variant) {
  assert.ok(variant.asr === "shafi" && variant.highLatitudeRule === "middleOfTheNight",
    `${variant.method}: Aladhan's times were recorded with the standard Asr and the middle of the night alone`)
  const fixture = ALADHAN_FIXTURES[variant.method]
  assert.strictEqual(fixture.offset.Asr, 0, `${variant.method}: Aladhan shifts its Asr`)
  const params = fixture.method.params
  const ishaByMinutes = /min$/.test(String(params.Isha))
  const keys = fixture.times.split(",")[0].split(" ")
  const asr = adhanReference({ method: "mwl", asr: variant.asr, highLatitudeRule: variant.highLatitudeRule })
  const angles = {
    fajrAngle: minutesOrDegrees(params.Fajr),
    ishaAngle: ishaByMinutes ? 0 : minutesOrDegrees(params.Isha),
    ishaInterval: ishaByMinutes ? minutesOrDegrees(params.Isha) : 0
  }
  return {
    identical: 0.92,
    borderline: 0.04,
    tolerance: (lat, date, key) => aladhanToleranceFor(lat, date, key, angles),
    dates: (city) => Object.keys(fixture.days[city]).map((iso) => {
      const [y, m, d] = iso.split("-").map(Number)
      return new Date(y, m - 1, d)
    }),
    times: (city, date) => {
      const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
      const clocks = fixture.days[city][iso].split(" ")
      const longitude = CITIES[city][1]
      const out = {}
      keys.forEach((key, i) => {
        const [h, min] = clocks[i].split(":").map(Number)
        const minutes = h * 60 + min
        const days = Math.round((USUAL_HOUR[key] * 60 - (minutes + 4 * longitude)) / 1440)
        out[key] = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + days) + minutes * 60000)
      })
      out.asr = asr.times(city, date).asr
      return out
    }
  }
}

function referenceFor(variant) {
  if (variant.method in ADHAN_METHODS) return adhanReference(variant)
  if (variant.method in ALADHAN_FIXTURES) return aladhanReference(variant)
  throw new Error(`${variant.method}: no reference to compare it with`)
}

function compare(variant) {
  variant = Object.assign({ asr: "shafi", highLatitudeRule: "middleOfTheNight", shafaq: "general" }, variant)
  const { method, asr, highLatitudeRule, shafaq } = variant
  const label = `${method} asr=${asr} ${highLatitudeRule}` + (SEASONAL_METHODS.includes(method) ? ` shafaq=${shafaq}` : "")
    + (variant.year ? ` ${variant.year}` : "") + (variant.cities ? ` in ${Object.keys(variant.cities).join(", ")}` : "")
  const config = Model.normalize({ method, asr, highLatitudeRule, shafaq })
  assert.strictEqual(config.method, method, `${label}: Model does not accept the method`)
  assert.strictEqual(config.shafaq, shafaq, `${label}: Model does not accept the shafaq`)
  const reference = referenceFor(variant)

  let total = 0
  let exact = 0
  let borderlineCount = 0
  const worst = []

  for (const [city, [lat, lng]] of Object.entries(variant.cities || CITIES)) {
    const location = { name: city, latitude: lat, longitude: lng }
    for (const date of reference.dates(city)) {
      const expected = reference.times(city, date)
      const day = Model.buildDay(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12), config, location)

      for (const row of day.rows) {
        const want = expected[row.key]
        const got = row.date
        total++
        if (!got || isNaN(want.getTime())) {
          worst.push(`${city} ${date.toDateString()} ${row.key}: expected ${want}, got ${got}`)
          continue
        }
        const diff = Math.round((got.getTime() - want.getTime()) / 60000)
        const tolerance = reference.tolerance(lat, date, row.key)
        if (tolerance > 1) borderlineCount++
        if (diff === 0) exact++
        else if (Math.abs(diff) > tolerance)
          worst.push(`${city} ${date.toDateString()} ${row.key}: ${diff} min`)
      }
    }
  }

  const ratio = exact / total
  assert.deepStrictEqual(worst.slice(0, 10), [], `${label}: differences beyond tolerance`)
  assert.ok(ratio >= reference.identical, `${label}: only ${(ratio * 100).toFixed(1)} % identical`)
  assert.ok(borderlineCount / total < reference.borderline, `${label}: too many borderline nights (${borderlineCount})`)
  return { label, total, ratio, borderlineCount }
}

// Every method with a reference.
const REFERENCE_METHODS = Object.keys(ADHAN_METHODS).concat(Object.keys(ALADHAN_FIXTURES))

const variants = REFERENCE_METHODS.map((method) => ({ method }))
variants.push({ method: "france12", asr: "hanafi" })
variants.push({ method: "mwl", highLatitudeRule: "seventhOfTheNight" })
variants.push({ method: "mwl", highLatitudeRule: "twilightAngle" })
variants.push({ method: "france12", highLatitudeRule: "seventhOfTheNight" })
// The Moonsighting Committee's Isha after the red twilight, and after the
// white; the general one above. Its seasonal rules replace the high-latitude
// rule, which changes nothing.
variants.push({ method: "moonsighting", shafaq: "ahmer" })
variants.push({ method: "moonsighting", shafaq: "abyad" })
variants.push({ method: "moonsighting", highLatitudeRule: "seventhOfTheNight" })
// Its seasons counted from the southern winter solstice, in a leap year,
// which the twelve cities, Jakarta near the equator their only southern
// one, and 2026 leave out.
const SOUTHERN_CITIES = { "Cape Town": [-33.9249, 18.4241], Wellington: [-41.2865, 174.7762] }
for (const shafaq of Object.keys(ADHAN_SHAFAQ))
  variants.push({ method: "moonsighting", shafaq, year: 2028, cities: SOUTHERN_CITIES })
variants.push({ method: "moonsighting", year: 2028 })

// The day's six times in Paris on the summer solstice, in milliseconds by key.
function solsticeTimes(settings) {
  const [latitude, longitude] = CITIES.Paris
  const paris = { name: "Paris", latitude, longitude }
  const day = Model.buildDay(new Date(2026, 5, 21, 12), Model.normalize(settings), paris)
  return Object.fromEntries(day.rows.map((row) => [row.key, row.date.getTime()]))
}

module.exports = function run(report) {
  // Every method Model offers is compared with a reference, and every
  // reference is a method Model offers.
  assert.deepStrictEqual(Model.METHOD_KEYS.filter((method) => method !== "custom").sort(), REFERENCE_METHODS.slice().sort())
  report(`${Model.METHOD_KEYS.length - 1} methods, ${Object.keys(ADHAN_METHODS).length} compared with adhan-js, `
    + `${Object.keys(ALADHAN_FIXTURES).length} with Aladhan`)

  for (const variant of variants) {
    const result = compare(variant)
    report(`${result.label.padEnd(42)} ${result.total} times, ${(result.ratio * 100).toFixed(1)} % identical to the minute` +
      (result.borderlineCount ? `, ${result.borderlineCount} borderline night(s)` : ""))
  }

  // Manual offsets are added on top of the method.
  const base = solsticeTimes({ method: "mwl" })
  const shifted = solsticeTimes({ method: "mwl", offsets: { fajr: 5, isha: -3 } })
  assert.strictEqual(shifted.fajr - base.fajr, 5 * 60000)
  assert.strictEqual(shifted.isha - base.isha, -3 * 60000)
  assert.strictEqual(shifted.dhuhr - base.dhuhr, 0)

  // Custom method: free angles.
  const custom = solsticeTimes({ method: "custom", custom: { fajrAngle: 12, ishaAngle: 12, ishaInterval: 0 } })
  assert.deepStrictEqual(custom, solsticeTimes({ method: "france12" }))
  report("manual offsets and custom method")
}
