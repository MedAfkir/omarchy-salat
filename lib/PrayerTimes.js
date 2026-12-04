.pragma library

// Astronomical computation of prayer times, and for the panel's sky, of where
// the sun stands in its day at an instant (altitude, hour angle) and of the
// moon's phase. An internal detail behind Model.
//
// Plain JavaScript with nothing from Qt: the same file runs in omarchy-shell
// and under node for the tests (test/run.js).
//
// Sun position: the U.S. Naval Observatory's approximate solar coordinates
// (accurate to about one arcminute). Each time is solved iteratively: the
// declination and the equation of time are recomputed at the instant of the
// event itself until the time settles. Moon: the largest terms of its
// longitude in Meeus, Astronomical Algorithms, chapter 47.
//
// The rules (methods, Asr shadow, high-latitude safety bounds, rounding to the
// minute) follow adhan-js, which the tests use as their reference; the
// methods adhan-js does not define follow Aladhan, the tests' reference for
// them.

var PRAYER_KEYS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"]

// Calculation methods. Angles in degrees below the horizon; ishaInterval in
// minutes after sunset (replaces the Isha angle when > 0); maghribAngle,
// when given, puts Maghrib after sunset, when the sun stands that far below
// the horizon; adjustments in minutes, specific to the method; roundUp,
// times rounded up to the next minute rather than to the nearest one;
// seasonal, Fajr and Isha held by the Moonsighting Committee's seasonal
// rules (SEASONAL_TWILIGHT) in place of the high-latitude rule.
//
// The parameters are adhan-js's for the methods it defines (Singapore's
// rounding up and Tehran's Maghrib angle included), and otherwise those of
// Aladhan's published method list, with the minutes Aladhan adds by default
// (5 to Dhuhr for Portugal and Morocco, 5 to Maghrib for Morocco). A
// Maghrib some minutes after sunset (Jordan, Portugal) is an adjustment.
// Portugal's Isha comes 77 minutes after that Maghrib, 3 minutes after
// sunset: 77 minutes after sunset, and the same 3 minutes added.
var METHODS = {
  france12: {
    fajrAngle: 12, ishaAngle: 12, ishaInterval: 0, adjustments: {}
  },
  mwl: {
    fajrAngle: 18, ishaAngle: 17, ishaInterval: 0, adjustments: { dhuhr: 1 }
  },
  isna: {
    fajrAngle: 15, ishaAngle: 15, ishaInterval: 0, adjustments: { dhuhr: 1 }
  },
  egypt: {
    fajrAngle: 19.5, ishaAngle: 17.5, ishaInterval: 0, adjustments: { dhuhr: 1 }
  },
  karachi: {
    fajrAngle: 18, ishaAngle: 18, ishaInterval: 0, adjustments: { dhuhr: 1 }
  },
  ummalqura: {
    fajrAngle: 18.5, ishaAngle: 0, ishaInterval: 90, adjustments: {}
  },
  gulf: {
    fajrAngle: 19.5, ishaAngle: 0, ishaInterval: 90, adjustments: {}
  },
  kuwait: {
    fajrAngle: 18, ishaAngle: 17.5, ishaInterval: 0, adjustments: {}
  },
  qatar: {
    fajrAngle: 18, ishaAngle: 0, ishaInterval: 90, adjustments: {}
  },
  dubai: {
    fajrAngle: 18.2, ishaAngle: 18.2, ishaInterval: 0,
    adjustments: { sunrise: -3, dhuhr: 3, asr: 3, maghrib: 3 }
  },
  singapore: {
    fajrAngle: 20, ishaAngle: 18, ishaInterval: 0, adjustments: { dhuhr: 1 }, roundUp: true
  },
  malaysia: {
    fajrAngle: 20, ishaAngle: 18, ishaInterval: 0, adjustments: {}
  },
  indonesia: {
    fajrAngle: 20, ishaAngle: 18, ishaInterval: 0, adjustments: {}
  },
  turkey: {
    fajrAngle: 18, ishaAngle: 17, ishaInterval: 0,
    adjustments: { sunrise: -7, dhuhr: 5, asr: 4, maghrib: 7 }
  },
  russia: {
    fajrAngle: 16, ishaAngle: 15, ishaInterval: 0, adjustments: {}
  },
  jordan: {
    fajrAngle: 18, ishaAngle: 18, ishaInterval: 0, adjustments: { maghrib: 5 }
  },
  portugal: {
    fajrAngle: 18, ishaAngle: 0, ishaInterval: 77, adjustments: { dhuhr: 5, maghrib: 3, isha: 3 }
  },
  tunisia: {
    fajrAngle: 18, ishaAngle: 18, ishaInterval: 0, adjustments: {}
  },
  algeria: {
    fajrAngle: 18, ishaAngle: 17, ishaInterval: 0, adjustments: {}
  },
  morocco: {
    fajrAngle: 19, ishaAngle: 17, ishaInterval: 0, adjustments: { dhuhr: 5, maghrib: 5 }
  },
  moonsighting: {
    fajrAngle: 18, ishaAngle: 18, ishaInterval: 0, adjustments: { dhuhr: 5, maghrib: 3 }, seasonal: true
  },
  tehran: {
    fajrAngle: 17.7, ishaAngle: 14, ishaInterval: 0, maghribAngle: 4.5, adjustments: {}
  },
  jafari: {
    fajrAngle: 16, ishaAngle: 14, ishaInterval: 0, maghribAngle: 4, adjustments: {}
  }
}

var HIGH_LATITUDE_RULES = ["middleOfTheNight", "seventhOfTheNight", "twilightAngle"]

// The twilight that ends at Isha in the Moonsighting Committee's seasonal
// rules: general (the red glow, then the white one in summer at higher
// latitudes), ahmer (the red glow: Shafi'i, Maliki, Hanbali) or abyad (the
// white glow: Hanafi).
var SHAFAQ_KINDS = ["general", "ahmer", "abyad"]

// The Moonsighting Committee's seasonal rules, as adhan-js has them: Fajr
// comes no earlier than some minutes before sunrise, Isha no later than some
// minutes after sunset. On four days of the year, counted from the winter
// solstice, 0, 91 (near the equinox), 137 and 183 (the summer solstice),
// those minutes are base at the equator, and at55 more at 55° of latitude,
// in proportion to the latitude between; then back in the same steps, 229,
// 275, and the next winter solstice. In between, they change linearly.
var SEASONAL_TWILIGHT = {
  fajr: { base: 75, at55: [28.65, 19.44, 32.74, 48.1] },
  general: { base: 75, at55: [25.6, 2.05, -9.21, 6.14] },
  ahmer: { base: 62, at55: [17.4, -7.16, 5.12, 19.44] },
  abyad: { base: 75, at55: [25.6, 7.16, 36.84, 81.84] }
}
var SEASONAL_DAYS = [0, 91, 137, 183, 229, 275, 366]
// Which of the four days' minutes each of those days takes.
var SEASONAL_POINTS = [0, 1, 2, 3, 2, 1, 0]

// From this latitude north, the Moonsighting Committee puts Fajr a seventh
// of the night before sunrise and Isha a seventh after sunset, still within
// the seasonal bounds. adhan-js compares the latitude itself, not its
// absolute value: no town lies that far south.
var SEVENTH_LATITUDE = 55

// ---------------------------------------------------------------- trigonometry in degrees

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

// ---------------------------------------------------------------- sun

// Julian day at 0 h UT of a Gregorian date (Meeus, chapter 7).
function julianDay(year, month, day) {
  if (month <= 2) {
    year -= 1
    month += 12
  }
  var a = Math.floor(year / 100)
  var b = 2 - a + Math.floor(a / 4)
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5
}

// Declination (degrees), equation of time (hours) and ecliptic longitude
// (degrees) at Julian day jd.
function sunAt(jd) {
  var d = jd - 2451545.0
  var g = wrap(357.529 + 0.98560028 * d, 360)
  var q = wrap(280.459 + 0.98564736 * d, 360)
  var lambda = wrap(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g), 360)
  var epsilon = 23.439 - 0.00000036 * d
  var rightAscension = wrap(datan2(dcos(epsilon) * dsin(lambda), dcos(lambda)) / 15, 24)
  var equation = q / 15 - rightAscension
  equation -= 24 * Math.round(equation / 24)
  return { declination: dasin(dsin(epsilon) * dsin(lambda)), equation: equation, longitude: lambda }
}

// Solar noon, in hours UT, for the sun's coordinates at that moment.
function solarNoon(sun, longitude) {
  return 12 - sun.equation - longitude / 15
}

// The hour angle (degrees from solar noon, 0 … 180) at which the sun stands
// at an altitude after noon, from a latitude, for its declination; it stands
// there before noon at the opposite angle. NaN when it never reaches that
// altitude that day (white nights, polar days and nights).
function hourAngleAt(altitude, latitude, declination) {
  var cosH = (dsin(altitude) - dsin(latitude) * dsin(declination))
    / (dcos(latitude) * dcos(declination))
  return cosH >= -1 && cosH <= 1 ? dacos(cosH) : NaN
}

// Time (in hours since 0 h UT of day jd0) when the sun crosses the given
// altitude, before (side = -1) or after (side = +1) solar noon; side = 0 gives
// solar noon itself. NaN when the sun never reaches that altitude that day
// (white nights at high latitudes).
function solve(jd0, latitude, longitude, guess, side, altitudeFor) {
  var t = guess
  for (var i = 0; i < 4; i++) {
    var sun = sunAt(jd0 + t / 24)
    var noon = solarNoon(sun, longitude)
    if (side === 0) {
      t = noon
      continue
    }
    var hourAngle = hourAngleAt(altitudeFor(sun.declination), latitude, sun.declination)
    if (isNaN(hourAngle)) return NaN
    t = noon + side * hourAngle / 15
  }
  return t
}

function fixedAltitude(altitude) {
  return function() { return altitude }
}

// Altitude of the sun when an object's shadow equals its own length (factor 1,
// Shafi'i) or twice it (factor 2, Hanafi), plus the noon shadow. The noon
// shadow uses the day's declination, fixed once and for all. Like adhan-js, it
// is taken at 0 h UT: in winter at high latitudes, where the Asr sun is very
// low, another convention shifts Asr by two minutes from common apps.
function asrAltitude(latitude, factor, declination) {
  return fixedAltitude(datan(1 / (factor + dtan(Math.abs(latitude - declination)))))
}

var HORIZON = -50 / 60 // refraction and the solar disc's semi-diameter

var UNIX_EPOCH_JD = 2440587.5 // Julian day of 1 January 1970, 0 h UT

function altitudeAt(latitude, declination, hourAngle) {
  return dasin(dsin(latitude) * dsin(declination) + dcos(latitude) * dcos(declination) * dcos(hourAngle))
}

// Where the sun stands in its day at an instant (a Date), seen from a
// latitude and longitude, on the same solar coordinates and solar noon as the
// times:
//   altitude         degrees above the horizon: geometric, without
//                    refraction, like the methods' angles. The sun stands at
//                    the method's angle at Fajr and Isha, at HORIZON at
//                    sunrise and Maghrib, and at its highest at Dhuhr.
//   highest          its altitude at solar noon, the day's highest
//   hourAngle        degrees from solar noon, -180 … 180: negative in the
//                    morning, 15° an hour
//   sunsetHourAngle  the hour angle at which it sets on HORIZON; it rises at
//                    the opposite angle. NaN on a day it does not rise or
//                    does not set (beyond the polar circles).
function sunCourse(date, latitude, longitude) {
  var ms = date.getTime()
  var sun = sunAt(UNIX_EPOCH_JD + ms / 86400000)
  var hourAngle = wrap(15 * (wrap(ms / 3600000, 24) - solarNoon(sun, longitude)) + 180, 360) - 180
  return {
    altitude: altitudeAt(latitude, sun.declination, hourAngle),
    highest: altitudeAt(latitude, sun.declination, 0),
    hourAngle: hourAngle,
    sunsetHourAngle: hourAngleAt(HORIZON, latitude, sun.declination)
  }
}

// ---------------------------------------------------------------- moon

// The Moon's geocentric ecliptic longitude (degrees) at Julian day jd: its
// mean longitude and the largest periodic terms of Meeus, Astronomical
// Algorithms, chapter 47 (those above 0.03°), good to about a tenth of a
// degree, a dozen minutes of its course. Each term is the multiples of D
// (mean elongation), M (the Sun's mean anomaly), M' (the Moon's mean anomaly)
// and F (its argument of latitude), then the amplitude in degrees.
var MOON_LONGITUDE_TERMS = [
  [0, 0, 1, 0, 6.288774], [2, 0, -1, 0, 1.274027], [2, 0, 0, 0, 0.658314],
  [0, 0, 2, 0, 0.213618], [0, 1, 0, 0, -0.185116], [0, 0, 0, 2, -0.114332],
  [2, 0, -2, 0, 0.058793], [2, -1, -1, 0, 0.057066], [2, 0, 1, 0, 0.053322],
  [2, -1, 0, 0, 0.045758], [0, 1, -1, 0, -0.040923], [1, 0, 0, 0, -0.034720],
  [0, 1, 1, 0, -0.030383]
]

function moonLongitude(jd) {
  var t = (jd - 2451545.0) / 36525
  var meanLongitude = 218.3164477 + 481267.88123421 * t
  var elongation = 297.8501921 + 445267.1114034 * t
  var sunAnomaly = 357.5291092 + 35999.0502909 * t
  var moonAnomaly = 134.9633964 + 477198.8675055 * t
  var latitudeArgument = 93.2720950 + 483202.0175233 * t
  var longitude = meanLongitude
  for (var i = 0; i < MOON_LONGITUDE_TERMS.length; i++) {
    var term = MOON_LONGITUDE_TERMS[i]
    longitude += term[4] * dsin(term[0] * elongation + term[1] * sunAnomaly
      + term[2] * moonAnomaly + term[3] * latitudeArgument)
  }
  return wrap(longitude, 360)
}

// The Moon's phase at an instant (a Date), the same seen from anywhere on
// Earth:
//   age          its age as a fraction of the lunation, by its elongation east
//                of the Sun: 0 new, 0.25 first quarter, 0.5 full, 0.75 last
//                quarter
//   illuminated  the fraction of its disc that is lit, 0 … 1
//   waxing       true from new moon to full moon
function moonPhase(date) {
  var jd = UNIX_EPOCH_JD + date.getTime() / 86400000
  var elongation = wrap(moonLongitude(jd) - sunAt(jd).longitude, 360)
  return {
    age: elongation / 360,
    illuminated: (1 - dcos(elongation)) / 2,
    waxing: elongation < 180
  }
}

// ---------------------------------------------------------------- parameters

function numberOr(value, fallback) {
  var n = Number(value)
  return value !== null && value !== undefined && value !== "" && isFinite(n) ? n : fallback
}

// Complete parameters from a method name and optional options:
//   { method, fajrAngle, ishaAngle, ishaInterval, asrFactor, highLatitudeRule,
//     shafaq, offsets: { fajr: 2, ... } }
// The result also has the method's maghribAngle (0 for Maghrib at sunset),
// roundUp and seasonal; shafaq matters only with seasonal.
// method "custom" (or unknown) starts from 12° / 12° and takes the given angles.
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
    maghribAngle: custom ? 0 : numberOr(base.maghribAngle, 0),
    roundUp: !custom && base.roundUp === true,
    seasonal: !custom && base.seasonal === true,
    asrFactor: Number(options.asrFactor) === 2 ? 2 : 1,
    highLatitudeRule: rule,
    shafaq: SHAFAQ_KINDS.indexOf(options.shafaq) !== -1 ? options.shafaq : "general",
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

// Days since the winter solstice of the hemisphere, on a date, as adhan-js
// counts them: the northern one on 21 December, 11 days before 1 January,
// the southern one on 21 June, the 172nd day of the year (173rd in a leap
// year).
function daysSinceSolstice(year, month, day, latitude) {
  var leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  var dayOfYear = julianDay(year, month, day) - julianDay(year, 1, 1) + 1
  var since = latitude >= 0 ? dayOfYear + 10 : dayOfYear - (leap ? 173 : 172)
  return wrap(since, leap ? 366 : 365)
}

// The minutes of one of the seasonal rules (SEASONAL_TWILIGHT) at a
// latitude, so many days after the winter solstice.
function seasonalMinutes(twilight, latitude, sinceSolstice) {
  function minutesOn(point) {
    return twilight.base + twilight.at55[SEASONAL_POINTS[point]] * Math.abs(latitude) / 55
  }
  var next = 1
  while (next < SEASONAL_DAYS.length - 1 && sinceSolstice >= SEASONAL_DAYS[next]) next++
  var from = SEASONAL_DAYS[next - 1]
  return minutesOn(next - 1)
    + (minutesOn(next) - minutesOn(next - 1)) * (sinceSolstice - from) / (SEASONAL_DAYS[next] - from)
}

// ---------------------------------------------------------------- computation

// Raw hours (since 0 h UT of the day), without adjustment or rounding.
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

  // The sun does not rise or does not set: nothing reliable to offer.
  if (isNaN(sunrise) || isNaN(sunset)) return null

  // Safety bounds: at high latitudes dawn may never "begin". Fajr does not
  // precede sunrise by more than a fraction of the night, and Isha does not
  // follow sunset by more than that fraction; with the seasonal rules, by
  // more than the season's minutes, and far north, Fajr and Isha are a
  // seventh of the night away from sunrise and sunset, within those minutes.
  var tomorrowSunrise = 24 + solve(jd0 + 1, latitude, longitude, 6 - shift, -1, fixedAltitude(HORIZON))
  var night = tomorrowSunrise - sunset
  if (params.seasonal) {
    var since = daysSinceSolstice(year, month, day, latitude)
    if (latitude >= SEVENTH_LATITUDE) {
      fajr = sunrise - night / 7
      isha = sunset + night / 7
    }
    var seasonalFajr = sunrise - seasonalMinutes(SEASONAL_TWILIGHT.fajr, latitude, since) / 60
    if (isNaN(fajr) || seasonalFajr > fajr) fajr = seasonalFajr
    var seasonalIsha = sunset + seasonalMinutes(SEASONAL_TWILIGHT[params.shafaq], latitude, since) / 60
    if (isNaN(isha) || seasonalIsha < isha) isha = seasonalIsha
  } else if (!isNaN(night)) {
    var portions = nightPortions(params)
    var safeFajr = sunrise - portions.fajr * night
    if (isNaN(fajr) || safeFajr > fajr) fajr = safeFajr
    if (params.ishaInterval <= 0) {
      var safeIsha = sunset + portions.isha * night
      if (isNaN(isha) || safeIsha < isha) isha = safeIsha
    }
  }

  // Maghrib by an angle: when the sun has sunk that far, provided it does so
  // between sunset and Isha; at sunset otherwise.
  var maghrib = sunset
  if (params.maghribAngle > 0) {
    var byAngle = solve(jd0, latitude, longitude, 18 - shift, 1, fixedAltitude(-params.maghribAngle))
    if (byAngle > sunset && byAngle < isha) maghrib = byAngle
  }

  return { fajr: fajr, sunrise: sunrise, dhuhr: dhuhr, asr: asr, maghrib: maghrib, isha: isha }
}

// Times of a civil day, as Date objects rounded to the nearest minute, or up
// to the next one for a method that rounds up (null for a time that cannot be
// computed).
//   date: a Date of which only the local year, month and day matter.
//   options: see resolveParams; an already resolved object works too.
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
    out[key] = new Date((params.roundUp ? Math.ceil(ms / 60000) : Math.round(ms / 60000)) * 60000)
  }
  return out
}

if (typeof module !== "undefined") {
  module.exports = {
    PRAYER_KEYS: PRAYER_KEYS,
    METHODS: METHODS,
    HIGH_LATITUDE_RULES: HIGH_LATITUDE_RULES,
    SHAFAQ_KINDS: SHAFAQ_KINDS,
    resolveParams: resolveParams,
    computeDay: computeDay,
    HORIZON: HORIZON,
    sunCourse: sunCourse,
    moonPhase: moonPhase
  }
}
