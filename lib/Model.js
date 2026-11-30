.pragma library

.import "PrayerTimes.js" as PrayerTimes

// Ce que le widget, le panneau et le service doivent calculer à l'identique :
// lecture des réglages, journée de prières, prochaine prière, textes en
// français et décision des notifications.
//
// Chaque surface relit le même fichier de réglages et appelle les mêmes
// fonctions pures, si bien qu'elles ne peuvent pas se contredire. Seul le
// service agit (notifications). Rien ici ne dépend de Qt : tout est testé sous
// node (test/model.test.js).

// Identifiant du plugin. Avant de publier, remplacez-le par un identifiant à
// vous (par exemple io.github.<pseudo>.salat), ici ET dans manifest.json.
var PLUGIN_ID = "salat.horaires"
// Cible IPC : `omarchy-shell salat <commande>`.
var IPC_TARGET = "salat"
var APP_NAME = "Salat"

var KEYS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"]

var LABELS = {
  fajr: "Fajr", sunrise: "Chourouq", dhuhr: "Dhohr",
  asr: "Asr", maghrib: "Maghrib", isha: "Icha"
}

var LABELS_AR = {
  fajr: "الفجر", sunrise: "الشروق", dhuhr: "الظهر",
  asr: "العصر", maghrib: "المغرب", isha: "العشاء"
}

// « C'est l'heure de la prière du Fajr », « … de l'Asr ».
var OF_PRAYER = {
  fajr: "du Fajr", sunrise: "du Chourouq", dhuhr: "du Dhohr",
  asr: "de l'Asr", maghrib: "du Maghrib", isha: "de l'Icha"
}

var GLYPH_MOON = ""
var GLYPH_SUN = ""

var DISPLAYS = ["both", "time", "countdown"]
var ASR_SCHOOLS = ["shafi", "hanafi"]

var WEATHER_LOCATION_RELATIVE = "/.local/state/omarchy/settings/weather.json"

// ---------------------------------------------------------------- chemins

// Réglages : $XDG_CONFIG_HOME/salat/config.json (~/.config/salat par défaut).
function configDir(home, xdgConfigHome) {
  var base = String(xdgConfigHome || "").length > 0 ? xdgConfigHome : home + "/.config"
  return base + "/salat"
}

// État (notifications déjà envoyées) : $XDG_STATE_HOME/salat.
function stateDir(home, xdgStateHome) {
  var base = String(xdgStateHome || "").length > 0 ? xdgStateHome : home + "/.local/state"
  return base + "/salat"
}

function weatherLocationPath(home) {
  return home + WEATHER_LOCATION_RELATIVE
}

// ---------------------------------------------------------------- réglages

function defaults() {
  return {
    location: { name: "", latitude: null, longitude: null },
    method: "france12",
    custom: { fajrAngle: 12, ishaAngle: 12, ishaInterval: 0 },
    asr: "shafi",
    highLatitudeRule: "middleOfTheNight",
    offsets: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
    display: "both",
    includeSunrise: true,
    nowMinutes: 10,
    notifications: {
      enabled: true,
      reminderMinutes: 0,
      prayers: { fajr: true, sunrise: false, dhuhr: true, asr: true, maghrib: true, isha: true }
    }
  }
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function numberIn(value, min, max, fallback) {
  if (value === null || value === undefined || value === "") return fallback
  var n = Number(value)
  if (!isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

// Une coordonnée hors limites est une erreur de saisie : on l'ignore plutôt
// que de la ramener à la borne (200° de latitude ne veut pas dire le pôle).
function coordinate(value, limit) {
  if (value === null || value === undefined || value === "") return null
  var n = Number(value)
  return isFinite(n) && Math.abs(n) <= limit ? n : null
}

function oneOf(value, allowed, fallback) {
  return allowed.indexOf(value) !== -1 ? value : fallback
}

function bool(value, fallback) {
  return typeof value === "boolean" ? value : fallback
}

// Complète et borne un objet de réglages : un champ absent ou invalide prend
// sa valeur par défaut, sans faire échouer le reste.
function normalize(raw) {
  var d = defaults()
  if (!isObject(raw)) return d
  var out = defaults()

  var loc = isObject(raw.location) ? raw.location : {}
  out.location = {
    name: typeof loc.name === "string" ? loc.name : "",
    latitude: coordinate(loc.latitude, 90),
    longitude: coordinate(loc.longitude, 180)
  }

  var methods = Object.keys(PrayerTimes.METHODS).concat(["custom"])
  out.method = oneOf(raw.method, methods, d.method)

  var custom = isObject(raw.custom) ? raw.custom : {}
  out.custom = {
    fajrAngle: numberIn(custom.fajrAngle, 0, 30, d.custom.fajrAngle),
    ishaAngle: numberIn(custom.ishaAngle, 0, 30, d.custom.ishaAngle),
    ishaInterval: numberIn(custom.ishaInterval, 0, 180, d.custom.ishaInterval)
  }

  out.asr = oneOf(raw.asr, ASR_SCHOOLS, d.asr)
  out.highLatitudeRule = oneOf(raw.highLatitudeRule, PrayerTimes.HIGH_LATITUDE_RULES, d.highLatitudeRule)

  var offsets = isObject(raw.offsets) ? raw.offsets : {}
  for (var i = 0; i < KEYS.length; i++)
    out.offsets[KEYS[i]] = Math.round(numberIn(offsets[KEYS[i]], -60, 60, 0))

  out.display = oneOf(raw.display, DISPLAYS, d.display)
  out.includeSunrise = bool(raw.includeSunrise, d.includeSunrise)
  out.nowMinutes = Math.round(numberIn(raw.nowMinutes, 0, 60, d.nowMinutes))

  var n = isObject(raw.notifications) ? raw.notifications : {}
  var prayers = isObject(n.prayers) ? n.prayers : {}
  out.notifications.enabled = bool(n.enabled, d.notifications.enabled)
  out.notifications.reminderMinutes = Math.round(numberIn(n.reminderMinutes, 0, 120, 0))
  for (var j = 0; j < KEYS.length; j++)
    out.notifications.prayers[KEYS[j]] = bool(prayers[KEYS[j]], d.notifications.prayers[KEYS[j]])

  return out
}

// null si le texte n'est pas du JSON valide (fichier en cours d'écriture,
// faute de frappe) : l'appelant garde alors les derniers réglages valides.
function parseConfig(text) {
  try {
    return normalize(JSON.parse(String(text || "")))
  } catch (e) {
    return null
  }
}

function serializeConfig(config) {
  return JSON.stringify(normalize(config), null, 2) + "\n"
}

// ---------------------------------------------------------------- position

function hasCoordinates(location) {
  return isObject(location)
    && location.latitude !== null && location.latitude !== undefined && location.latitude !== ""
    && location.longitude !== null && location.longitude !== undefined && location.longitude !== ""
    && isFinite(Number(location.latitude)) && isFinite(Number(location.longitude))
}

// Le fichier de position météo d'Omarchy :
// {"name": ..., "latitude": ..., "longitude": ...}.
function parseWeatherLocation(text) {
  try {
    var json = JSON.parse(String(text || ""))
    if (!isObject(json)) return null
    var loc = {
      name: typeof json.name === "string" ? json.name : "",
      latitude: coordinate(json.latitude, 90),
      longitude: coordinate(json.longitude, 180)
    }
    return hasCoordinates(loc) ? loc : null
  } catch (e) {
    return null
  }
}

// La position utilisée : celle des réglages si elle est complète, sinon celle
// de la météo d'Omarchy, sinon aucune. Jamais de géolocalisation par IP.
function effectiveLocation(config, weatherLocation) {
  if (config && hasCoordinates(config.location))
    return {
      name: config.location.name,
      latitude: Number(config.location.latitude),
      longitude: Number(config.location.longitude),
      source: "config"
    }
  if (hasCoordinates(weatherLocation))
    return {
      name: weatherLocation.name,
      latitude: Number(weatherLocation.latitude),
      longitude: Number(weatherLocation.longitude),
      source: "omarchy"
    }
  return null
}

function locationText(location) {
  if (!location) return ""
  if (String(location.name || "").length > 0) return location.name
  return Number(location.latitude).toFixed(3) + ", " + Number(location.longitude).toFixed(3)
}

// ---------------------------------------------------------------- calcul

function paramsFor(config) {
  var custom = config.method === "custom"
  return PrayerTimes.resolveParams({
    method: config.method,
    fajrAngle: custom ? config.custom.fajrAngle : null,
    ishaAngle: custom ? config.custom.ishaAngle : null,
    ishaInterval: custom ? config.custom.ishaInterval : null,
    asrFactor: config.asr === "hanafi" ? 2 : 1,
    highLatitudeRule: config.highLatitudeRule,
    offsets: config.offsets
  })
}

function formatAngle(value) {
  return String(value).replace(".", ",") + "°"
}

function methodLabel(config) {
  var preset = PrayerTimes.METHODS[config.method]
  var text
  if (preset) {
    text = preset.label
  } else {
    var c = config.custom
    text = "Personnalisée (Fajr " + formatAngle(c.fajrAngle) + ", Icha "
      + (c.ishaInterval > 0 ? c.ishaInterval + " min" : formatAngle(c.ishaAngle)) + ")"
  }
  return text + (config.asr === "hanafi" ? " · Asr hanafite" : "")
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12)
}

// La journée vue depuis l'instant `now` :
//   rows      les six horaires du jour civil (Fajr … Icha), pour le panneau ;
//   schedule  hier, aujourd'hui et demain à la suite, pour trouver la
//             prochaine prière après l'Icha et pour les notifications ;
//   next      le prochain horaire à venir (le Chourouq compte si
//             includeSunrise) ; current, la dernière prière commencée ;
//   nowActive vrai pendant les nowMinutes qui suivent le début d'une prière.
// null sans position.
function buildDay(now, config, location) {
  if (!location) return null
  var params = paramsFor(config)
  var schedule = []
  var rows = []
  for (var offset = -1; offset <= 1; offset++) {
    var date = addDays(now, offset)
    var times = PrayerTimes.computeDay(date, location.latitude, location.longitude, params)
    for (var i = 0; i < KEYS.length; i++) {
      var key = KEYS[i]
      var entry = { key: key, date: times[key], isPrayer: key !== "sunrise", dayOffset: offset }
      if (offset === 0) rows.push(entry)
      if (entry.date) schedule.push(entry)
    }
  }
  schedule.sort(function(a, b) { return a.date - b.date })

  var t = now.getTime()
  var next = null
  var current = null
  for (var j = 0; j < schedule.length; j++) {
    var e = schedule[j]
    if (e.date.getTime() > t) {
      if (next === null && (e.isPrayer || config.includeSunrise)) next = e
    } else if (e.isPrayer) {
      current = e
    }
  }

  var nowActive = current !== null && config.nowMinutes > 0
    && t - current.date.getTime() < config.nowMinutes * 60000

  return {
    now: now,
    rows: rows,
    schedule: schedule,
    next: next,
    current: current,
    nowActive: nowActive,
    remainingMs: next ? next.date.getTime() - t : 0,
    location: location,
    methodLabel: methodLabel(config)
  }
}

// ---------------------------------------------------------------- textes

function pad2(n) {
  return n < 10 ? "0" + n : String(n)
}

function formatTime(date) {
  if (!date) return "--:--"
  return pad2(date.getHours()) + ":" + pad2(date.getMinutes())
}

// Minutes restantes arrondies vers le haut : « 1 min » jusqu'au dernier
// moment, jamais « 0 min » avant l'heure.
function remainingMinutes(ms) {
  return Math.max(0, Math.ceil(ms / 60000))
}

// Forme courte pour la barre : « 1h05 », « 12 min ».
function formatCountdown(ms) {
  var m = remainingMinutes(ms)
  if (m >= 60) return Math.floor(m / 60) + "h" + pad2(m % 60)
  return m + " min"
}

// Forme longue pour le panneau et les notifications : « dans 1 h 05 ».
function formatCountdownLong(ms) {
  var m = remainingMinutes(ms)
  if (m >= 60) return "dans " + Math.floor(m / 60) + " h " + pad2(m % 60)
  if (m <= 1) return "dans moins d'une minute"
  return "dans " + m + " min"
}

var WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"]
var MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
  "août", "septembre", "octobre", "novembre", "décembre"]

function formatDateLong(date) {
  var day = date.getDate() === 1 ? "1er" : String(date.getDate())
  return WEEKDAYS[date.getDay()] + " " + day + " " + MONTHS[date.getMonth()] + " " + date.getFullYear()
}

function label(key) {
  return LABELS[key] || key
}

// Texte de la barre, selon le réglage display :
//   both       « Asr 15:42 · 1h12 »
//   time       « Asr 15:42 »
//   countdown  « Asr dans 1h12 »
// et « Asr · maintenant » pendant les premières minutes d'une prière.
function barText(day, config) {
  if (!day) return APP_NAME
  if (day.nowActive) return label(day.current.key) + " · maintenant"
  if (!day.next) return APP_NAME
  var name = label(day.next.key)
  if (config.display === "time") return name + " " + formatTime(day.next.date)
  if (config.display === "countdown") return name + " dans " + formatCountdown(day.remainingMs)
  return name + " " + formatTime(day.next.date) + " · " + formatCountdown(day.remainingMs)
}

function tooltipText(day) {
  if (!day) return "Salat : aucune position. Cliquez pour voir comment la régler."
  if (!day.next) return ""
  return label(day.next.key) + " à " + formatTime(day.next.date) + ", "
    + formatCountdownLong(day.remainingMs)
}

// ---------------------------------------------------------------- notifications

function localDayKey(date) {
  return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate())
}

// L'heure fait partie du tampon : si un réglage déplace une prière, c'est une
// nouvelle annonce et non une annonce déjà faite.
function announceStamp(entry) {
  return localDayKey(entry.date) + ":" + entry.key + ":" + formatTime(entry.date)
}

// Ce que le service doit faire à l'instant nowMs.
//   schedule   day.schedule
//   fired      tampons déjà traités (tableau)
//   grace      secondes pendant lesquelles une annonce manquée part encore
// Renvoie { alerts: [{ kind: "time"|"reminder", entry, stamp, minutes }],
//           silent: [tampons à noter sans rien envoyer] }.
// Une prière passée pendant la veille de l'ordinateur est notée en silence au
// réveil au lieu d'envoyer trois notifications d'un coup.
function dueAlerts(schedule, nowMs, config, fired, grace) {
  var out = { alerts: [], silent: [] }
  var n = config.notifications
  if (!n.enabled || !schedule) return out
  var reminder = n.reminderMinutes
  for (var i = 0; i < schedule.length; i++) {
    var entry = schedule[i]
    if (!n.prayers[entry.key]) continue
    var elapsed = (nowMs - entry.date.getTime()) / 1000
    if (elapsed > 86400) continue
    var stamp = announceStamp(entry)

    if (elapsed >= 0) {
      if (fired.indexOf(stamp) !== -1) continue
      if (elapsed <= grace) out.alerts.push({ kind: "time", entry: entry, stamp: stamp, minutes: 0 })
      else out.silent.push(stamp)
      continue
    }

    if (reminder > 0) {
      var until = -elapsed
      var reminderStamp = stamp + ":rappel"
      if (until <= reminder * 60 && fired.indexOf(reminderStamp) === -1) {
        // Moins d'une minute avant : l'annonce elle-même arrive, inutile de
        // la précéder d'un rappel.
        if (until >= 60)
          out.alerts.push({ kind: "reminder", entry: entry, stamp: reminderStamp,
            minutes: remainingMinutes(until * 1000) })
        else out.silent.push(reminderStamp)
      }
    }
  }
  return out
}

// Titre et texte d'une notification.
function notificationText(alert) {
  var entry = alert.entry
  var name = label(entry.key)
  var time = formatTime(entry.date)
  if (alert.kind === "reminder") {
    return {
      headline: name + " dans " + alert.minutes + " min",
      body: (entry.key === "sunrise" ? "Lever du soleil" : "Prière " + OF_PRAYER[entry.key])
        + " à " + time + ".",
      glyph: entry.key === "sunrise" ? GLYPH_SUN : GLYPH_MOON
    }
  }
  if (entry.key === "sunrise") {
    return {
      headline: name + " · " + time,
      body: "Lever du soleil : le temps du Fajr est terminé.",
      glyph: GLYPH_SUN
    }
  }
  return {
    headline: name + " · " + time,
    body: "C'est l'heure de la prière " + OF_PRAYER[entry.key] + ".",
    glyph: GLYPH_MOON
  }
}

// Ne garde que les tampons récents : deux jours suffisent à la protection
// contre les doublons, et le fichier ne grossit pas indéfiniment.
function trimFired(fired) {
  return fired.length > 40 ? fired.slice(fired.length - 40) : fired
}

function parseFired(text) {
  try {
    var json = JSON.parse(String(text || ""))
    if (!isObject(json) || !Array.isArray(json.fired)) return []
    return json.fired.filter(function(s) { return typeof s === "string" })
  } catch (e) {
    return []
  }
}

function serializeFired(fired) {
  return JSON.stringify({ fired: trimFired(fired) }, null, 2) + "\n"
}

if (typeof module !== "undefined") {
  module.exports = {
    PLUGIN_ID: PLUGIN_ID, IPC_TARGET: IPC_TARGET, APP_NAME: APP_NAME, KEYS: KEYS,
    LABELS: LABELS, LABELS_AR: LABELS_AR, OF_PRAYER: OF_PRAYER,
    configDir: configDir, stateDir: stateDir, weatherLocationPath: weatherLocationPath,
    defaults: defaults, normalize: normalize, parseConfig: parseConfig,
    serializeConfig: serializeConfig, parseWeatherLocation: parseWeatherLocation,
    effectiveLocation: effectiveLocation, locationText: locationText,
    paramsFor: paramsFor, methodLabel: methodLabel, buildDay: buildDay,
    formatTime: formatTime, formatCountdown: formatCountdown,
    formatCountdownLong: formatCountdownLong, formatDateLong: formatDateLong,
    label: label, barText: barText, tooltipText: tooltipText,
    announceStamp: announceStamp, dueAlerts: dueAlerts,
    notificationText: notificationText, trimFired: trimFired,
    parseFired: parseFired, serializeFired: serializeFired
  }
}
