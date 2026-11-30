// Compare le moteur de calcul (lib/PrayerTimes.js) à adhan-js, la
// bibliothèque de référence, sur une année entière, plusieurs villes et
// toutes les méthodes proposées.
//
// Tolérance : une minute d'écart au plus (les deux arrondissent à la minute la
// plus proche, et les formules solaires diffèrent de quelques secondes : un
// horaire qui tombe à 30 s près d'une minute ronde part d'un côté ou de
// l'autre), et au moins 95 % de résultats identiques à la minute près. Les
// écarts mesurés sont symétriques (autant de +1 que de −1), sans biais ; l'Asr,
// où le soleil descend en biais, en concentre la plus grande part.

const assert = require("assert")
const adhan = require("adhan")
const { load } = require("./qmljs")

const PrayerTimes = load("lib/PrayerTimes.js")

const CITIES = {
  Paris: [48.8566, 2.3522],
  Lyon: [45.764, 4.8357],
  Marseille: [43.2965, 5.3698],
  Lille: [50.6292, 3.0573],
  Strasbourg: [48.5734, 7.7521],
  Bruxelles: [50.8503, 4.3517],
  Casablanca: [33.5731, -7.5898],
  Alger: [36.7538, 3.0588],
  Montreal: [45.5019, -73.5674],
  LaMecque: [21.4225, 39.8262],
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
  throw new Error("méthode sans équivalent adhan : " + method)
}

const RULES = {
  middleOfTheNight: adhan.HighLatitudeRule.MiddleOfTheNight,
  seventhOfTheNight: adhan.HighLatitudeRule.SeventhOfTheNight,
  twilightAngle: adhan.HighLatitudeRule.TwilightAngle
}

// Quand le soleil descend à peine plus bas que l'angle du Fajr ou de l'Icha,
// l'horaire tombe près du milieu de la nuit et devient hypersensible : un
// centième de degré de déclinaison le déplace de plusieurs minutes, et les deux
// bibliothèques peuvent trancher différemment entre l'horaire astronomique et
// la borne de sécurité. La tolérance suit donc la marge (en degrés) entre la
// descente maximale du soleil et l'angle :
//   moins de 0,5° : nuit limite, une demi-heure (Lille ou Oslo en été) ;
//   moins de 1,5° : trois minutes ;
//   au-delà, et pour toutes les autres prières : une minute.
function toleranceFor(lat, date, key, params) {
  if (key !== "fajr" && key !== "isha") return 1
  const angle = key === "fajr" ? params.fajrAngle : params.ishaAngle
  if (key === "isha" && params.ishaInterval > 0) return 1
  const jd = PrayerTimes.julianDay(date.getFullYear(), date.getMonth() + 1, date.getDate())
  const declination = PrayerTimes.sunAt(jd).declination
  const lowestDepression = 90 - Math.abs(lat) - Math.sign(lat) * declination
  const margin = Math.abs(lowestDepression - angle)
  if (margin < 0.5) return 30
  if (margin < 1.5) return 3
  return 1
}

function compare(variant) {
  const { method, asrFactor = 1, rule = "middleOfTheNight" } = variant
  let total = 0
  let exact = 0
  let borderlineCount = 0
  const worst = []

  for (const [city, [lat, lng]] of Object.entries(CITIES)) {
    const coordinates = new adhan.Coordinates(lat, lng)
    // Un jour sur trois de 2026, plus le 1er janvier 2027 pour le changement d'année.
    for (let offset = 0; offset <= 365; offset += 3) {
      const date = new Date(2026, 0, 1 + offset)
      const params = adhanParams(method)
      params.madhab = asrFactor === 2 ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi
      params.highLatitudeRule = RULES[rule]
      const expected = new adhan.PrayerTimes(coordinates, date, params)
      const actual = PrayerTimes.computeDay(date, lat, lng, {
        method, asrFactor, highLatitudeRule: rule
      })

      for (const key of PrayerTimes.PRAYER_KEYS) {
        const want = expected[key]
        const got = actual[key]
        total++
        if (!got || isNaN(want.getTime())) {
          worst.push(`${city} ${date.toDateString()} ${key}: attendu ${want.toISOString()}, obtenu ${got}`)
          continue
        }
        const diff = Math.round((got.getTime() - want.getTime()) / 60000)
        const tolerance = toleranceFor(lat, date, key, params)
        if (tolerance > 1) borderlineCount++
        if (diff === 0) exact++
        else if (Math.abs(diff) > tolerance)
          worst.push(`${city} ${date.toDateString()} ${key}: ${diff} min`)
      }
    }
  }

  const ratio = exact / total
  const label = `${method} asr=${asrFactor} ${rule}`
  assert.deepStrictEqual(worst.slice(0, 10), [], `${label} : écarts de plus d'une minute`)
  assert.ok(ratio >= 0.95, `${label} : seulement ${(ratio * 100).toFixed(1)} % identiques`)
  assert.ok(borderlineCount / total < 0.03, `${label} : trop de nuits limites (${borderlineCount})`)
  return { label, total, ratio, borderlineCount }
}

const variants = Object.keys(PrayerTimes.METHODS).map((method) => ({ method }))
variants.push({ method: "france12", asrFactor: 2 })
variants.push({ method: "mwl", rule: "seventhOfTheNight" })
variants.push({ method: "mwl", rule: "twilightAngle" })
variants.push({ method: "france12", rule: "seventhOfTheNight" })

module.exports = function run(report) {
  for (const variant of variants) {
    const result = compare(variant)
    report(`${result.label.padEnd(42)} ${result.total} horaires, ${(result.ratio * 100).toFixed(1)} % identiques à la minute` +
      (result.borderlineCount ? `, ${result.borderlineCount} nuit(s) limite(s)` : ""))
  }

  // Les décalages manuels s'ajoutent après la méthode.
  const date = new Date(2026, 5, 21)
  const base = PrayerTimes.computeDay(date, 48.8566, 2.3522, { method: "mwl" })
  const shifted = PrayerTimes.computeDay(date, 48.8566, 2.3522, {
    method: "mwl", offsets: { fajr: 5, isha: -3 }
  })
  assert.strictEqual(shifted.fajr - base.fajr, 5 * 60000)
  assert.strictEqual(shifted.isha - base.isha, -3 * 60000)
  assert.strictEqual(shifted.dhuhr - base.dhuhr, 0)

  // Méthode personnalisée : angles libres.
  const custom = PrayerTimes.computeDay(date, 48.8566, 2.3522, {
    method: "custom", fajrAngle: 12, ishaAngle: 12
  })
  const france = PrayerTimes.computeDay(date, 48.8566, 2.3522, { method: "france12" })
  assert.strictEqual(custom.fajr.getTime(), france.fajr.getTime())
  report("décalages manuels et méthode personnalisée")
}
