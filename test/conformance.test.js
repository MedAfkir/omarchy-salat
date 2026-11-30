// Method conformance: for every calculation method, the day of prayers that
// Model returns is compared with adhan-js, the reference library, over a whole
// year in twelve cities.
//
// Tolerance: at most one minute apart (both round to the nearest minute, and
// their solar formulas differ by a few seconds, so a time that falls within
// 30 s of a round minute can go either way), and at least 95 % of times
// identical to the minute. The measured differences are symmetric (as many +1
// as -1), with no bias; Asr, when the sun sinks at a slant, accounts for most
// of them.

const assert = require("assert")
const adhan = require("adhan")
const { load } = require("./qmljs")

const Model = load("lib/Model.js")

const CITIES = {
  Paris: [48.8566, 2.3522],
  Lyon: [45.764, 4.8357],
  Marseille: [43.2965, 5.3698],
  Lille: [50.6292, 3.0573],
  Strasbourg: [48.5734, 7.7521],
  Brussels: [50.8503, 4.3517],
  Casablanca: [33.5731, -7.5898],
  Algiers: [36.7538, 3.0588],
  Montreal: [45.5019, -73.5674],
  Mecca: [21.4225, 39.8262],
  Jakarta: [-6.2088, 106.8456],
  Oslo: [59.9139, 10.7522]
}

function adhanParams(method) {
  const M = adhan.CalculationMethod
  switch (method) {
    case "france12": {
      const p = M.Other()
      p.fajrAngle = 12
      p.ishaAngle = 12
      return p
    }
    case "mwl": return M.MuslimWorldLeague()
    case "isna": return M.NorthAmerica()
    case "egypt": return M.Egyptian()
    case "karachi": return M.Karachi()
    case "ummalqura": return M.UmmAlQura()
    case "kuwait": return M.Kuwait()
    case "qatar": return M.Qatar()
    case "dubai": return M.Dubai()
    case "turkey": return M.Turkey()
  }
  throw new Error("no adhan-js equivalent for method " + method)
}

const ADHAN_RULES = {
  middleOfTheNight: adhan.HighLatitudeRule.MiddleOfTheNight,
  seventhOfTheNight: adhan.HighLatitudeRule.SeventhOfTheNight,
  twilightAngle: adhan.HighLatitudeRule.TwilightAngle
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

// When the sun dips barely below the Fajr or Isha angle, the time falls near
// the middle of the night and becomes hypersensitive: a hundredth of a degree
// of declination moves it by several minutes, and the two libraries can settle
// differently between the astronomical time and the safety bound. The
// tolerance therefore follows the margin (in degrees) between the sun's lowest
// depression and the angle:
//   under 0.5°: borderline night, half an hour (Lille or Oslo in summer);
//   under 1.5°: three minutes;
//   beyond, and for every other prayer: one minute.
function toleranceFor(lat, date, key, params) {
  if (key !== "fajr" && key !== "isha") return 1
  const angle = key === "fajr" ? params.fajrAngle : params.ishaAngle
  if (key === "isha" && params.ishaInterval > 0) return 1
  const lowestDepression = 90 - Math.abs(lat) - Math.sign(lat) * declination(date)
  const margin = Math.abs(lowestDepression - angle)
  if (margin < 0.5) return 30
  if (margin < 1.5) return 3
  return 1
}

function compare(variant) {
  const { method, asr = "shafi", highLatitudeRule = "middleOfTheNight" } = variant
  const label = `${method} asr=${asr} ${highLatitudeRule}`
  const config = Model.normalize({ method, asr, highLatitudeRule })
  assert.strictEqual(config.method, method, `${label}: Model does not accept the method`)

  let total = 0
  let exact = 0
  let borderlineCount = 0
  const worst = []

  for (const [city, [lat, lng]] of Object.entries(CITIES)) {
    const coordinates = new adhan.Coordinates(lat, lng)
    const location = { name: city, latitude: lat, longitude: lng }
    // One day in three of 2026, plus 1 January 2027 for the change of year.
    for (let offset = 0; offset <= 365; offset += 3) {
      const date = new Date(2026, 0, 1 + offset)
      const params = adhanParams(method)
      params.madhab = asr === "hanafi" ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi
      params.highLatitudeRule = ADHAN_RULES[highLatitudeRule]
      const expected = new adhan.PrayerTimes(coordinates, date, params)
      const day = Model.buildDay(new Date(2026, 0, 1 + offset, 12), config, location)

      for (const row of day.rows) {
        const want = expected[row.key]
        const got = row.date
        total++
        if (!got || isNaN(want.getTime())) {
          worst.push(`${city} ${date.toDateString()} ${row.key}: expected ${want.toISOString()}, got ${got}`)
          continue
        }
        const diff = Math.round((got.getTime() - want.getTime()) / 60000)
        const tolerance = toleranceFor(lat, date, row.key, params)
        if (tolerance > 1) borderlineCount++
        if (diff === 0) exact++
        else if (Math.abs(diff) > tolerance)
          worst.push(`${city} ${date.toDateString()} ${row.key}: ${diff} min`)
      }
    }
  }

  const ratio = exact / total
  assert.deepStrictEqual(worst.slice(0, 10), [], `${label}: differences beyond tolerance`)
  assert.ok(ratio >= 0.95, `${label}: only ${(ratio * 100).toFixed(1)} % identical`)
  assert.ok(borderlineCount / total < 0.03, `${label}: too many borderline nights (${borderlineCount})`)
  return { label, total, ratio, borderlineCount }
}

const variants = Model.METHOD_KEYS.filter((method) => method !== "custom").map((method) => ({ method }))
variants.push({ method: "france12", asr: "hanafi" })
variants.push({ method: "mwl", highLatitudeRule: "seventhOfTheNight" })
variants.push({ method: "mwl", highLatitudeRule: "twilightAngle" })
variants.push({ method: "france12", highLatitudeRule: "seventhOfTheNight" })

// The day's six times in Paris on the summer solstice, in milliseconds by key.
function solsticeTimes(settings) {
  const [latitude, longitude] = CITIES.Paris
  const paris = { name: "Paris", latitude, longitude }
  const day = Model.buildDay(new Date(2026, 5, 21, 12), Model.normalize(settings), paris)
  return Object.fromEntries(day.rows.map((row) => [row.key, row.date.getTime()]))
}

module.exports = function run(report) {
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
