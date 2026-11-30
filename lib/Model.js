.pragma library

.import "PrayerTimes.js" as PrayerTimes

// What the bar widget, the panel and the service must compute identically:
// reading the settings, the day of prayers, the next prayer, the interface
// texts and the notification decisions.
//
// Every surface re-reads the same settings file and calls the same pure
// functions, so they can never disagree. Only the service acts (notifications).
// Nothing here depends on Qt: everything is tested under node (test/).

// Plugin id, also declared in manifest.json. The bar widget's IPC target and
// the panel's module name derive from it.
var PLUGIN_ID = "io.github.medafkir.salat"
// The service's IPC target: `omarchy-shell salat <command>`.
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

// Each prayer name with its French article, for the notification and panel
// texts.
var OF_PRAYER = {
  fajr: "du Fajr", sunrise: "du Chourouq", dhuhr: "du Dhohr",
  asr: "de l'Asr", maghrib: "du Maghrib", isha: "de l'Icha"
}

var GLYPH_MOON = ""
var GLYPH_SUN = ""

// Calculation methods accepted by the `method` setting.
var METHOD_KEYS = Object.keys(PrayerTimes.METHODS).concat(["custom"])

var DISPLAYS = ["both", "time", "countdown"]
var ASR_SCHOOLS = ["shafi", "hanafi"]

var WEATHER_LOCATION_RELATIVE = "/.local/state/omarchy/settings/weather.json"

// ---------------------------------------------------------------- paths

// Settings: $XDG_CONFIG_HOME/salat/config.json (~/.config/salat by default).
function configDir(home, xdgConfigHome) {
  var base = String(xdgConfigHome || "").length > 0 ? xdgConfigHome : home + "/.config"
  return base + "/salat"
}

// State (notifications already sent): $XDG_STATE_HOME/salat.
function stateDir(home, xdgStateHome) {
  var base = String(xdgStateHome || "").length > 0 ? xdgStateHome : home + "/.local/state"
  return base + "/salat"
}

function weatherLocationPath(home) {
  return home + WEATHER_LOCATION_RELATIVE
}

// ---------------------------------------------------------------- settings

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

// An out-of-range coordinate is a typing error: it is ignored rather than
// clamped (a latitude of 200° does not mean the pole).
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

// Completes and bounds a settings object: a missing or invalid field takes its
// default value without failing the rest.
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

  out.method = oneOf(raw.method, METHOD_KEYS, d.method)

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

// null when the text is not valid JSON (a file being written, a typo): the
// caller then keeps the last valid settings.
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

// ---------------------------------------------------------------- location

function hasCoordinates(location) {
  return isObject(location)
    && location.latitude !== null && location.latitude !== undefined && location.latitude !== ""
    && location.longitude !== null && location.longitude !== undefined && location.longitude !== ""
    && isFinite(Number(location.latitude)) && isFinite(Number(location.longitude))
}

// Omarchy's weather location file:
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

// The location in use: the one in the settings if complete, otherwise
// Omarchy's weather location, otherwise none. Never IP geolocation.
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

// ---------------------------------------------------------------- computation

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

// The day of prayers as seen from the instant `now`:
//   rows      the six times of the civil day (Fajr … Isha), for the panel;
//   schedule  yesterday, today and tomorrow in a row, to find the next
//             prayer after Isha and for the notifications;
//   next      the next upcoming time (sunrise counts if includeSunrise);
//             current, the last prayer that has begun;
//   nowActive true during the nowMinutes after a prayer begins.
// null without a location.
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

// ---------------------------------------------------------------- texts

function pad2(n) {
  return n < 10 ? "0" + n : String(n)
}

function formatTime(date) {
  if (!date) return "--:--"
  return pad2(date.getHours()) + ":" + pad2(date.getMinutes())
}

// Remaining minutes rounded up: "1 min" until the last moment, never "0 min"
// before the time.
function remainingMinutes(ms) {
  return Math.max(0, Math.ceil(ms / 60000))
}

// Short form for the bar: "1h05", "12 min".
function formatCountdown(ms) {
  var m = remainingMinutes(ms)
  if (m >= 60) return Math.floor(m / 60) + "h" + pad2(m % 60)
  return m + " min"
}

// Long form for the panel and the notifications: a full phrase around hours
// and minutes ("1 h 05"), or a phrase for less than a minute.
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

// The bar text, according to the display setting:
//   both       name, time and countdown ("Asr 15:42 · 1h12")
//   time       name and time ("Asr 15:42")
//   countdown  name, a word for "in" and the countdown
// and the name with a word for "now" during the first minutes of a prayer.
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

// The time is part of the stamp: if a setting moves a prayer, it is a new
// announcement, not one already made.
function announceStamp(entry) {
  return localDayKey(entry.date) + ":" + entry.key + ":" + formatTime(entry.date)
}

// What the service must do at the instant nowMs.
//   schedule   day.schedule
//   fired      stamps already handled (array)
//   grace      seconds during which a missed announcement is still sent
// Returns { alerts: [{ kind: "time"|"reminder", entry, stamp, minutes }],
//           silent: [stamps to record without sending anything] }.
// A prayer that passed while the computer was suspended is recorded silently
// on wake-up instead of sending three notifications at once.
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
      // The suffix is stored in the state file: kept as is so that reminders
      // already sent are still recognised after an upgrade.
      var reminderStamp = stamp + ":rappel"
      if (until <= reminder * 60 && fired.indexOf(reminderStamp) === -1) {
        // Less than a minute before: the announcement itself is coming, no
        // need for a reminder first.
        if (until >= 60)
          out.alerts.push({ kind: "reminder", entry: entry, stamp: reminderStamp,
            minutes: remainingMinutes(until * 1000) })
        else out.silent.push(reminderStamp)
      }
    }
  }
  return out
}

// Headline and body of a notification.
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

// Keeps only recent stamps: two days are enough to prevent duplicates, and
// the file does not grow forever.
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
    METHOD_KEYS: METHOD_KEYS,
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
