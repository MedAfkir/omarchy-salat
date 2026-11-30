.pragma library

// Calcul astronomique des horaires de prière.
//
// Du JavaScript pur, sans rien de Qt : le même fichier tourne dans
// omarchy-shell et sous node pour les tests (test/run.js).
//
// Position du soleil : coordonnées solaires approchées de l'U.S. Naval
// Observatory (précises à environ une minute d'arc). Chaque horaire est résolu
// par itération : la déclinaison et l'équation du temps sont recalculées à
// l'instant même de l'événement jusqu'à ce que l'heure se stabilise.
//
// Les règles (méthodes, ombre de l'Asr, bornes de sécurité aux hautes
// latitudes, arrondi à la minute) suivent adhan-js, que les tests utilisent
// comme référence.

var PRAYER_KEYS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"]

// Méthodes de calcul. Angles en degrés sous l'horizon ; ishaInterval en
// minutes après le Maghrib (remplace l'angle de l'Icha quand il est > 0) ;
// adjustments en minutes, propres à la méthode (repris d'adhan-js).
var METHODS = {
  france12: {
    label: "Musulmans de France (12°)",
    fajrAngle: 12, ishaAngle: 12, ishaInterval: 0, adjustments: {}
  },
  mwl: {
    label: "Ligue islamique mondiale (18° / 17°)",
    fajrAngle: 18, ishaAngle: 17, ishaInterval: 0, adjustments: { dhuhr: 1 }
  },
  isna: {
    label: "ISNA, Amérique du Nord (15°)",
    fajrAngle: 15, ishaAngle: 15, ishaInterval: 0, adjustments: { dhuhr: 1 }
  },
  egypt: {
    label: "Autorité égyptienne (19,5° / 17,5°)",
    fajrAngle: 19.5, ishaAngle: 17.5, ishaInterval: 0, adjustments: { dhuhr: 1 }
  },
  karachi: {
    label: "Université de Karachi (18°)",
    fajrAngle: 18, ishaAngle: 18, ishaInterval: 0, adjustments: { dhuhr: 1 }
  },
  ummalqura: {
    label: "Umm al-Qura, La Mecque (18,5° / 90 min)",
    fajrAngle: 18.5, ishaAngle: 0, ishaInterval: 90, adjustments: {}
  },
  kuwait: {
    label: "Koweït (18° / 17,5°)",
    fajrAngle: 18, ishaAngle: 17.5, ishaInterval: 0, adjustments: {}
  },
  qatar: {
    label: "Qatar (18° / 90 min)",
    fajrAngle: 18, ishaAngle: 0, ishaInterval: 90, adjustments: {}
  },
  dubai: {
    label: "Dubaï (18,2°)",
    fajrAngle: 18.2, ishaAngle: 18.2, ishaInterval: 0,
    adjustments: { sunrise: -3, dhuhr: 3, asr: 3, maghrib: 3 }
  },
  turkey: {
    label: "Diyanet, Turquie (18° / 17°)",
    fajrAngle: 18, ishaAngle: 17, ishaInterval: 0,
    adjustments: { sunrise: -7, dhuhr: 5, asr: 4, maghrib: 7 }
  }
}

var HIGH_LATITUDE_RULES = ["middleOfTheNight", "seventhOfTheNight", "twilightAngle"]

// ---------------------------------------------------------------- trigonométrie en degrés

var RAD = Math.PI / 180

function dsin(d) { return Math.sin(d * RAD) }
function dcos(d) { return Math.cos(d * RAD) }
function dtan(d) { return Math.tan(d * RAD) }
function dasin(x) { return Math.asin(x) / RAD }
function dacos(x) { return Math.acos(x) / RAD }
function datan(x) { return Math.atan(x) / RAD }
function datan2(y, x) { return Math.atan2(y, x) / RAD }

function wrap(value, range) {
  var r = value % range
  return r < 0 ? r + range : r
}

// ---------------------------------------------------------------- soleil

// Jour julien à 0 h UT d'une date grégorienne (Meeus, chapitre 7).
function julianDay(year, month, day) {
  if (month <= 2) {
    year -= 1
    month += 12
  }
  var a = Math.floor(year / 100)
  var b = 2 - a + Math.floor(a / 4)
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5
}

// Déclinaison (degrés) et équation du temps (heures) au jour julien jd.
function sunAt(jd) {
  var d = jd - 2451545.0
  var g = wrap(357.529 + 0.98560028 * d, 360)
  var q = wrap(280.459 + 0.98564736 * d, 360)
  var lambda = wrap(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g), 360)
  var epsilon = 23.439 - 0.00000036 * d
  var rightAscension = wrap(datan2(dcos(epsilon) * dsin(lambda), dcos(lambda)) / 15, 24)
  var equation = q / 15 - rightAscension
  equation -= 24 * Math.round(equation / 24)
  return { declination: dasin(dsin(epsilon) * dsin(lambda)), equation: equation }
}

// Heure (en heures depuis 0 h UT du jour jd0) où le soleil passe à l'altitude
// donnée, avant (side = -1) ou après (side = +1) le midi solaire ; side = 0
// donne le midi solaire lui-même. NaN quand le soleil n'atteint jamais cette
// altitude ce jour-là (nuits blanches des hautes latitudes).
function solve(jd0, latitude, longitude, guess, side, altitudeFor) {
  var t = guess
  for (var i = 0; i < 4; i++) {
    var sun = sunAt(jd0 + t / 24)
    var noon = 12 - sun.equation - longitude / 15
    if (side === 0) {
      t = noon
      continue
    }
    var altitude = altitudeFor(sun.declination)
    var cosH = (dsin(altitude) - dsin(latitude) * dsin(sun.declination))
      / (dcos(latitude) * dcos(sun.declination))
    if (!(cosH >= -1 && cosH <= 1)) return NaN
    t = noon + side * dacos(cosH) / 15
  }
  return t
}

function fixedAltitude(altitude) {
  return function() { return altitude }
}

// Altitude du soleil quand l'ombre d'un objet vaut sa propre longueur
// (factor 1, chaféite) ou le double (factor 2, hanafite), plus l'ombre de midi.
// L'ombre de midi se calcule avec la déclinaison du jour, figée une fois pour
// toutes. Comme adhan-js, on prend celle de 0 h UT : en hiver aux hautes
// latitudes, où le soleil de l'Asr est très bas, une autre convention décale
// l'Asr de deux minutes par rapport aux applications courantes.
function asrAltitude(latitude, factor, declination) {
  return fixedAltitude(datan(1 / (factor + dtan(Math.abs(latitude - declination)))))
}

var HORIZON = -50 / 60 // réfraction et demi-diamètre du disque solaire

// ---------------------------------------------------------------- paramètres

function numberOr(value, fallback) {
  var n = Number(value)
  return value !== null && value !== undefined && value !== "" && isFinite(n) ? n : fallback
}

// Paramètres complets à partir d'un nom de méthode et d'options facultatives :
//   { method, fajrAngle, ishaAngle, ishaInterval, asrFactor, highLatitudeRule,
//     offsets: { fajr: 2, ... } }
// method "custom" (ou inconnue) part de 12° / 12° et prend les angles donnés.
function resolveParams(options) {
  options = options || {}
  var preset = METHODS[options.method] || null
  var base = preset || METHODS.france12
  var custom = preset === null
  var rule = HIGH_LATITUDE_RULES.indexOf(options.highLatitudeRule) !== -1
    ? options.highLatitudeRule : "middleOfTheNight"
  var params = {
    method: preset ? options.method : "custom",
    fajrAngle: custom ? numberOr(options.fajrAngle, base.fajrAngle) : base.fajrAngle,
    ishaAngle: custom ? numberOr(options.ishaAngle, base.ishaAngle) : base.ishaAngle,
    ishaInterval: custom ? numberOr(options.ishaInterval, 0) : base.ishaInterval,
    asrFactor: Number(options.asrFactor) === 2 ? 2 : 1,
    highLatitudeRule: rule,
    adjustments: {}
  }
  for (var i = 0; i < PRAYER_KEYS.length; i++) {
    var key = PRAYER_KEYS[i]
    var methodShift = custom ? 0 : numberOr(base.adjustments[key], 0)
    var userShift = options.offsets ? numberOr(options.offsets[key], 0) : 0
    params.adjustments[key] = methodShift + userShift
  }
  return params
}

function nightPortions(params) {
  if (params.highLatitudeRule === "seventhOfTheNight") return { fajr: 1 / 7, isha: 1 / 7 }
  if (params.highLatitudeRule === "twilightAngle")
    return { fajr: params.fajrAngle / 60, isha: params.ishaAngle / 60 }
  return { fajr: 1 / 2, isha: 1 / 2 }
}

// ---------------------------------------------------------------- calcul

// Heures brutes (depuis 0 h UT du jour), sans ajustement ni arrondi.
function rawHours(year, month, day, latitude, longitude, params) {
  var jd0 = julianDay(year, month, day)
  var shift = longitude / 15

  var sunrise = solve(jd0, latitude, longitude, 6 - shift, -1, fixedAltitude(HORIZON))
  var sunset = solve(jd0, latitude, longitude, 18 - shift, 1, fixedAltitude(HORIZON))
  var dhuhr = solve(jd0, latitude, longitude, 12 - shift, 0, null)
  var asr = solve(jd0, latitude, longitude, 15 - shift, 1,
    asrAltitude(latitude, params.asrFactor, sunAt(jd0).declination))
  var fajr = solve(jd0, latitude, longitude, 5 - shift, -1, fixedAltitude(-params.fajrAngle))
  var isha = params.ishaInterval > 0
    ? sunset + params.ishaInterval / 60
    : solve(jd0, latitude, longitude, 19 - shift, 1, fixedAltitude(-params.ishaAngle))

  // Le soleil ne se lève ou ne se couche pas : rien de fiable à proposer.
  if (isNaN(sunrise) || isNaN(sunset)) return null

  // Bornes de sécurité : aux hautes latitudes l'aube peut ne jamais
  // « commencer ». Fajr ne précède pas le lever de plus d'une fraction de la
  // nuit, et l'Icha ne suit pas le coucher de plus de cette fraction.
  var tomorrowSunrise = 24 + solve(jd0 + 1, latitude, longitude, 6 - shift, -1, fixedAltitude(HORIZON))
  var night = tomorrowSunrise - sunset
  var portions = nightPortions(params)
  if (!isNaN(night)) {
    var safeFajr = sunrise - portions.fajr * night
    if (isNaN(fajr) || safeFajr > fajr) fajr = safeFajr
    if (params.ishaInterval <= 0) {
      var safeIsha = sunset + portions.isha * night
      if (isNaN(isha) || safeIsha < isha) isha = safeIsha
    }
  }

  return { fajr: fajr, sunrise: sunrise, dhuhr: dhuhr, asr: asr, maghrib: sunset, isha: isha }
}

// Horaires d'une journée civile, en objets Date arrondis à la minute la plus
// proche (null pour un horaire impossible à calculer).
//   date : une Date dont seuls l'année, le mois et le jour locaux comptent.
//   options : voir resolveParams ; un objet déjà résolu marche aussi.
function computeDay(date, latitude, longitude, options) {
  var params = options && options.adjustments ? options : resolveParams(options)
  var year = date.getFullYear()
  var month = date.getMonth() + 1
  var day = date.getDate()
  var hours = rawHours(year, month, day, Number(latitude), Number(longitude), params)
  var midnightUtc = Date.UTC(year, month - 1, day)
  var out = {}
  for (var i = 0; i < PRAYER_KEYS.length; i++) {
    var key = PRAYER_KEYS[i]
    var h = hours ? hours[key] : NaN
    if (h === undefined || isNaN(h)) {
      out[key] = null
      continue
    }
    var ms = midnightUtc + h * 3600000 + params.adjustments[key] * 60000
    out[key] = new Date(Math.round(ms / 60000) * 60000)
  }
  return out
}

if (typeof module !== "undefined") {
  module.exports = {
    PRAYER_KEYS: PRAYER_KEYS,
    METHODS: METHODS,
    HIGH_LATITUDE_RULES: HIGH_LATITUDE_RULES,
    julianDay: julianDay,
    sunAt: sunAt,
    resolveParams: resolveParams,
    computeDay: computeDay
  }
}
