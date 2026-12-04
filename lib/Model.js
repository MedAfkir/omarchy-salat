.pragma library

.import "PrayerTimes.js" as PrayerTimes
.import "Hijri.js" as Hijri
.import "TimeZones.js" as TimeZones

// What the bar widget, the panel and the service must compute identically:
// reading the settings, the day of prayers, the next prayer, the sky over the
// panel, the interface texts and the notification decisions.
//
// Every surface re-reads the same settings file and calls the same pure
// functions, so they can never disagree. Only the service sends
// notifications, and only the bar widget writes the settings file, for the
// panel's settings view.
// Nothing here depends on Qt: everything is tested under node (test/).

// Plugin id, also declared in manifest.json. The bar widget's IPC target and
// the panel's module name derive from it.
var PLUGIN_ID = "io.github.medafkir.salat"
// The service's IPC target: `omarchy-shell salat <command>`.
var IPC_TARGET = "salat"
var APP_NAME = "Salat"

var KEYS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"]

var GLYPH_MOON = ""
var GLYPH_SUN = ""

// Calculation methods accepted by the `method` setting.
var METHOD_KEYS = Object.keys(PrayerTimes.METHODS).concat(["custom"])
// The method the times use until the user confirms one (methodSuggestion),
// and the one offered in a region without a method of its own.
var DEFAULT_METHOD = "mwl"

var DISPLAYS = ["both", "time", "countdown"]
var ASR_SCHOOLS = ["shafi", "hanafi"]
// How prayer names read: in the language's own words, in Arabic script, or
// in the international transliteration, whatever the language.
var NAME_STYLES = ["local", "arabic", "transliteration"]
// The clock times are written on: the format locale's own, or forced.
var TIME_FORMATS = ["auto", "24h", "12h"]

// The bounds of the calculation settings: custom angles in degrees below
// the horizon, Isha's fixed interval after Maghrib and the shift of each
// time, in minutes.
var ANGLE_MAX = 30
var ISHA_INTERVAL_MAX = 180
var OFFSET_MAX = 60
// Isha by minutes after Maghrib starts from Umm al-Qura's and Qatar's 90.
var ISHA_INTERVAL_START = 90
// The bounds of the display and notification settings, in minutes: how
// long a prayer that has begun stays in the bar, and how long before a
// prayer its reminder comes.
var NOW_MINUTES_MAX = 60
var REMINDER_MAX = 120
// The Hijri date moves by up to two days either way, to match a community
// whose months start before or after Umm al-Qura's; the settings view offers
// each of these days.
var HIJRI_ADJUSTMENTS = [-2, -1, 0, 1, 2]
var HIJRI_ADJUSTMENT_MAX = HIJRI_ADJUSTMENTS[HIJRI_ADJUSTMENTS.length - 1]
// The reminders the settings view offers, in minutes, none first; a reminder
// set by hand in the file shows among them.
var REMINDER_PRESETS = [0, 5, 10, 15, 30]
// A fixed Jumu'a time starts at half past one, between Dhuhr's earliest and
// latest over the year in most places.
var JUMUA_TIME_START = "13:30"
// A switch's options, off then on: a step toward the end edge, where its
// knob stands when on, turns it on.
var SWITCH = [false, true]

// Where the location comes from: Omarchy's weather location, a city found by
// the settings view's search, or coordinates typed by hand.
var LOCATION_SOURCES = ["omarchy", "search", "coordinates"]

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
    location: { source: "omarchy", name: "", latitude: null, longitude: null },
    method: DEFAULT_METHOD,
    // Whether the user chose the method: until then, the day view offers
    // the method of their region (methodSuggestion).
    methodConfirmed: false,
    custom: { fajrAngle: 12, ishaAngle: 12, ishaInterval: 0 },
    asr: "shafi",
    highLatitudeRule: "middleOfTheNight",
    // The twilight the Moonsighting Committee's Isha follows.
    shafaq: "general",
    offsets: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
    display: "both",
    prayerNames: "local",
    timeFormat: "auto",
    includeSunrise: true,
    nowMinutes: 10,
    // Days the Hijri date moves by, from Umm al-Qura's.
    hijriAdjustment: 0,
    // A fixed time for Jumu'a, the mosque's, in place of Friday's Dhuhr.
    jumua: { fixed: false, time: JUMUA_TIME_START },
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
    source: locationSource(loc),
    name: typeof loc.name === "string" ? loc.name : "",
    latitude: coordinate(loc.latitude, 90),
    longitude: coordinate(loc.longitude, 180)
  }

  out.method = oneOf(raw.method, METHOD_KEYS, d.method)
  // Whether the method was chosen, as the file says. A file that does not
  // say, from v0.1, which suggested nothing, chose the method it names. Only
  // the default method waits for a confirmation: another one, written by
  // hand in the file, was chosen too.
  var named = METHOD_KEYS.indexOf(raw.method) !== -1
  out.methodConfirmed = bool(raw.methodConfirmed, named) || out.method !== DEFAULT_METHOD

  var custom = isObject(raw.custom) ? raw.custom : {}
  out.custom = {
    fajrAngle: numberIn(custom.fajrAngle, 0, ANGLE_MAX, d.custom.fajrAngle),
    ishaAngle: numberIn(custom.ishaAngle, 0, ANGLE_MAX, d.custom.ishaAngle),
    ishaInterval: numberIn(custom.ishaInterval, 0, ISHA_INTERVAL_MAX, d.custom.ishaInterval)
  }

  out.asr = oneOf(raw.asr, ASR_SCHOOLS, d.asr)
  out.highLatitudeRule = oneOf(raw.highLatitudeRule, PrayerTimes.HIGH_LATITUDE_RULES, d.highLatitudeRule)
  out.shafaq = oneOf(raw.shafaq, PrayerTimes.SHAFAQ_KINDS, d.shafaq)

  var offsets = isObject(raw.offsets) ? raw.offsets : {}
  for (var i = 0; i < KEYS.length; i++)
    out.offsets[KEYS[i]] = Math.round(numberIn(offsets[KEYS[i]], -OFFSET_MAX, OFFSET_MAX, 0))

  out.display = oneOf(raw.display, DISPLAYS, d.display)
  out.prayerNames = oneOf(raw.prayerNames, NAME_STYLES, d.prayerNames)
  out.timeFormat = oneOf(raw.timeFormat, TIME_FORMATS, d.timeFormat)
  out.includeSunrise = bool(raw.includeSunrise, d.includeSunrise)
  out.nowMinutes = Math.round(numberIn(raw.nowMinutes, 0, NOW_MINUTES_MAX, d.nowMinutes))
  out.hijriAdjustment = Math.round(numberIn(raw.hijriAdjustment, -HIJRI_ADJUSTMENT_MAX, HIJRI_ADJUSTMENT_MAX,
    d.hijriAdjustment))

  var jumua = isObject(raw.jumua) ? raw.jumua : {}
  out.jumua.fixed = bool(jumua.fixed, d.jumua.fixed)
  out.jumua.time = typedTime(jumua.time) || d.jumua.time

  var n = isObject(raw.notifications) ? raw.notifications : {}
  var prayers = isObject(n.prayers) ? n.prayers : {}
  out.notifications.enabled = bool(n.enabled, d.notifications.enabled)
  out.notifications.reminderMinutes = Math.round(numberIn(n.reminderMinutes, 0, REMINDER_MAX, d.notifications.reminderMinutes))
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

// ---------------------------------------------------------------- settings view
//
// The settings the panel's settings view changes, each by its path in the
// settings file ("method", "offsets.isha" …):
//   section  the part of the view it sits in
//   kind     what a new value must be: a choice among options, a switch
//            (off or on, its options false and true), a number from min
//            to max, whole or not, or a time of day, "HH:MM", typed as a
//            clock shows it (typedTime); step, how far a step from the
//            keyboard takes it, in minutes for a time (none for a
//            coordinate). A choice among presets takes a number from min
//            to max, whole or not: its options are the presets and its
//            value, chips in the view; a choice with chips, its options as
//            chips. Switches are a group of switches, one per key of
//            toggles, each a setting of its own (path.key): the group takes
//            no value. The search is the city search's line, which takes no
//            value either.
//   label    its name in the view, in the language of tr
//   unit     "degrees", "minutes" or "days", for a number or a choice of
//            minutes or days
//   timeKey  for a time's shift, the time it moves ("isha"): its row of the
//            view's table shows that time as shifted (shiftedTime)
//   example  for a time of day, the one a refusal gives as an example
//   signed   a number shown with its sign, "+5"
//   zeroLabel  for a choice among presets, the name of its 0, "None"
//   note     for a choice among presets or with chips, the line under its
//            chips (fieldNote)
var FIELD_RULES = (function() {
  var rules = {
    // Where the location comes from, as chips, and the location in use.
    // Back to Omarchy's weather location, the place goes: the settings'
    // coordinates would come first.
    "location.source": {
      section: "location", kind: "choice", options: LOCATION_SOURCES, chips: true,
      label: function(tr) { return tr.t("settings.location.source") },
      note: function(now, day, config, tr) { return locationNote(day, config, tr) },
      write: function(config, value) {
        if (value === "omarchy") config.location = defaults().location
        else config.location.source = value
      }
    },
    // The city search: a line to type in, and the places found under it.
    // Not a key of the file: a place picked is (pickPlace).
    "location.search": {
      section: "location", kind: "search",
      label: function(tr) { return tr.t("settings.location.search") },
      read: function() { return "" }
    },
    // Coordinates typed by hand: the name of a place found before no longer
    // goes with them.
    "location.latitude": {
      section: "location", kind: "number", min: -90, max: 90, unit: "degrees",
      label: function(tr) { return tr.t("settings.location.latitude") },
      write: function(config, value) { config.location.latitude = value; config.location.name = "" }
    },
    "location.longitude": {
      section: "location", kind: "number", min: -180, max: 180, unit: "degrees",
      label: function(tr) { return tr.t("settings.location.longitude") },
      write: function(config, value) { config.location.longitude = value; config.location.name = "" }
    },
    // A method chosen, the one suggested confirmed or another, is the
    // user's: the suggestion is not offered again.
    "method": {
      section: "calculation", kind: "choice", options: METHOD_KEYS,
      label: function(tr) { return tr.t("settings.method") },
      write: function(config, value) { config.method = value; config.methodConfirmed = true }
    },
    "custom.fajrAngle": {
      section: "calculation", kind: "number", min: 0, max: ANGLE_MAX, step: 0.5, unit: "degrees",
      label: function(tr) { return fill(tr.t("settings.fajrAngle"), [label("fajr", tr)]) }
    },
    // How Isha is timed: by its angle, or a fixed number of minutes after
    // Maghrib. Not a key of the file: an ishaInterval of 0 there means the
    // angle.
    "custom.isha": {
      section: "calculation", kind: "choice", options: ["angle", "interval"],
      label: function(tr) { return label("isha", tr) },
      read: function(config) { return config.custom.ishaInterval > 0 ? "interval" : "angle" },
      write: function(config, value) {
        if (value === "angle") config.custom.ishaInterval = 0
        else if (config.custom.ishaInterval === 0) config.custom.ishaInterval = ISHA_INTERVAL_START
      }
    },
    "custom.ishaAngle": {
      section: "calculation", kind: "number", min: 0, max: ANGLE_MAX, step: 0.5, unit: "degrees",
      label: function(tr) { return fill(tr.t("settings.ishaAngle"), [label("isha", tr)]) }
    },
    "custom.ishaInterval": {
      section: "calculation", kind: "number", min: 1, max: ISHA_INTERVAL_MAX, whole: true, step: 1, unit: "minutes",
      label: function(tr) { return fill(tr.t("settings.ishaInterval"), [label("maghrib", tr)]) }
    },
    "asr": {
      section: "calculation", kind: "choice", options: ASR_SCHOOLS,
      label: function(tr) { return label("asr", tr) }
    },
    "highLatitudeRule": {
      section: "calculation", kind: "choice", options: PrayerTimes.HIGH_LATITUDE_RULES,
      label: function(tr) { return tr.t("settings.highLatitudeRule") }
    },
    "shafaq": {
      section: "calculation", kind: "choice", options: PrayerTimes.SHAFAQ_KINDS,
      label: function(tr) { return fill(tr.t("settings.shafaq"), [label("isha", tr)]) }
    },
    "display": {
      section: "display", kind: "choice", options: DISPLAYS,
      label: function(tr) { return tr.t("settings.display") }
    },
    "prayerNames": {
      section: "display", kind: "choice", options: NAME_STYLES,
      label: function(tr) { return tr.t("settings.prayerNames") }
    },
    "timeFormat": {
      section: "display", kind: "choice", options: TIME_FORMATS,
      label: function(tr) { return tr.t("settings.timeFormat") }
    },
    "includeSunrise": {
      section: "display", kind: "switch", options: SWITCH,
      label: function(tr) { return fill(tr.t("settings.includeSunrise"), [label("sunrise", tr)]) }
    },
    "nowMinutes": {
      section: "display", kind: "number", min: 0, max: NOW_MINUTES_MAX, whole: true, step: 1, unit: "minutes",
      label: function(tr) { return tr.t("settings.nowMinutes") }
    },
    // Days the Hijri date moves by, and the date they give today.
    "hijriAdjustment": {
      section: "hijri", kind: "choice", presets: HIJRI_ADJUSTMENTS,
      min: -HIJRI_ADJUSTMENT_MAX, max: HIJRI_ADJUSTMENT_MAX, whole: true, unit: "days", signed: true,
      label: function(tr) { return tr.t("settings.hijriAdjustment") },
      note: function(now, day, config, tr) {
        return fill(tr.t("settings.hijriAdjustment.today"), [hijriText(now, config, tr)])
      }
    },
    // A fixed time for Jumu'a in place of Friday's Dhuhr, and that time.
    "jumua.fixed": {
      section: "jumua", kind: "switch", options: SWITCH,
      label: function(tr) { return fill(tr.t("settings.jumua.fixed"), [label("dhuhr", tr)]) }
    },
    "jumua.time": {
      section: "jumua", kind: "time", step: 5, example: JUMUA_TIME_START,
      label: function(tr) { return tr.t("settings.jumua.time") }
    },
    "notifications.enabled": {
      section: "notifications", kind: "switch", options: SWITCH,
      label: function(tr) { return tr.t("settings.notifications.enabled") }
    },
    // The times that notify, a chip each in the view.
    "notifications.prayers": {
      section: "notifications", kind: "switches", toggles: KEYS,
      label: function(tr) { return tr.t("settings.notifications.prayers") }
    },
    "notifications.reminderMinutes": {
      section: "notifications", kind: "choice", presets: REMINDER_PRESETS,
      min: 0, max: REMINDER_MAX, whole: true, unit: "minutes",
      label: function(tr) { return tr.t("settings.notifications.reminderMinutes") },
      zeroLabel: function(tr) { return tr.t("settings.notifications.reminderMinutes.none") },
      note: function(now, day, config, tr) { return reminderPreview(day, config, tr) }
    }
  }
  KEYS.forEach(function(key) {
    rules["offsets." + key] = {
      section: "offsets", kind: "number", min: -OFFSET_MAX, max: OFFSET_MAX, whole: true, step: 1, unit: "minutes",
      timeKey: key, signed: true,
      label: function(tr) { return label(key, tr) }
    }
    rules["notifications.prayers." + key] = {
      section: "notifications", kind: "switch", options: SWITCH,
      label: function(tr) { return label(key, tr) }
    }
  })
  return rules
})()

// A number as the user types it, written the language's way: ASCII,
// Arabic-Indic or Persian digits; a point, a comma or the Arabic decimal
// separator; a sign. null when the text is not one plain number.
function typedNumber(value) {
  if (typeof value === "number") return isFinite(value) ? value : null
  if (typeof value !== "string") return null
  var text = asciiDigits(value.trim())
    .replace(/[,\u066B]/g, ".")
    .replace(/^\u2212/, "-")
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return null
  return Number(text)
}

var MINUTES_IN_DAY = 24 * 60

// A time of day, "HH:MM", as minutes since midnight.
function minutesOf(time) {
  var parts = time.split(":")
  return Number(parts[0]) * 60 + Number(parts[1])
}

// Minutes since midnight as a time of day, "HH:MM".
function timeOf(minutes) {
  return pad2(Math.floor(minutes / 60)) + ":" + pad2(minutes % 60)
}

// A time of day alone, "HH:MM", as formatTime writes it: "1:30 PM". It is
// placed on a day without a clock change, which would move it.
function formatTimeOfDay(time, tr) {
  return formatTime(atTime(new Date(2000, 0, 1), time), tr)
}

// Arabic-Indic and Persian digits written as ASCII ones.
function asciiDigits(text) {
  return text
    .replace(/[\u0660-\u0669]/g, function(digit) { return String(digit.charCodeAt(0) - 0x0660) })
    .replace(/[\u06F0-\u06F9]/g, function(digit) { return String(digit.charCodeAt(0) - 0x06F0) })
}

// A time of day as the user types it or the file holds it: "13:30", "9:05",
// "13h30", "1330", "13", in the language's digits; on a 12-hour clock with
// its AM/PM marker after it, AM or PM, or the format locale's (tr.am, tr.pm,
// see reader) when tr is given. "HH:MM", or null when the text is not a
// time of day.
function typedTime(value, tr) {
  if (typeof value !== "string") return null
  var match = /^(\d{1,2})(?:\s*[:hH.]?\s*(\d{2}))?\s*(.*)$/.exec(asciiDigits(value.trim()))
  if (!match) return null
  var hours = Number(match[1])
  var minutes = match[2] === undefined ? 0 : Number(match[2])
  var written = match[3].toUpperCase()
  if (written !== "") {
    var am = ["AM", tr && tr.am]
    var pm = ["PM", tr && tr.pm]
    if (am.indexOf(written) === -1 && pm.indexOf(written) === -1) return null
    if (hours < 1 || hours > 12) return null
    hours = hours % 12 + (pm.indexOf(written) !== -1 ? 12 : 0)
  }
  if (hours > 23 || minutes > 59) return null
  return timeOf(hours * 60 + minutes)
}

// A key typed on a number field starts typing the number when a number can
// begin with it: a digit, a sign or a decimal separator, the language's way.
function startsNumber(key) {
  return typeof key === "string" && key.length === 1 && key.trim() === key && typedNumber(key + "0") !== null
}

// A rule's options, for a setting's value: its own, or its presets with a
// value set by hand among them, in order.
function optionsOf(rule, value) {
  if (!rule.presets) return rule.options
  if (rule.presets.indexOf(value) !== -1) return rule.presets.slice()
  return rule.presets.concat([value]).sort(function(a, b) { return a - b })
}

// The value a rule takes, or undefined when it refuses it; a time is read
// with tr's AM/PM markers.
function acceptedValue(rule, value, tr) {
  if (rule.options) return rule.options.indexOf(value) !== -1 ? value : undefined
  if (rule.kind === "time") return typedTime(value, tr) || undefined
  if (rule.min === undefined) return undefined
  var n = typedNumber(value)
  if (n === null || n < rule.min || n > rule.max) return undefined
  return rule.whole && n !== Math.round(n) ? undefined : n
}

function readPath(config, path) {
  var parts = path.split(".")
  var value = config
  for (var i = 0; i < parts.length; i++) value = value[parts[i]]
  return value
}

function writePath(config, path, value) {
  var parts = path.split(".")
  var target = config
  for (var i = 0; i < parts.length - 1; i++) target = target[parts[i]]
  target[parts[parts.length - 1]] = value
}

// Applies a change the user makes in the settings view: the setting at path
// takes value, a time read with tr's AM/PM markers (see typedTime). Returns
//   { config, problem: null }  the settings with the change, normalized,
//                              ready to be written to the file;
//   { config, problem }        the settings unchanged and why the value is
//                              refused (problemText says it to the user).
// The settings given are left as they were.
function applySetting(config, path, value, tr) {
  var next = normalize(config)
  var rule = FIELD_RULES[path]
  var accepted = rule ? acceptedValue(rule, value, tr) : undefined
  if (accepted === undefined) return { config: next, problem: { path: path } }
  if (rule.write) rule.write(next, accepted)
  else writePath(next, path, accepted)
  return { config: normalize(next), problem: null }
}

// A step from the keyboard (h and l, the arrow keys) on the setting at path,
// toward direction (-1 or 1): the previous or the next option, staying at
// the first and the last, a switch off or on; a step down or up, staying
// within the bounds, a time within the day; nothing on a group of switches,
// whose chips the view walks, or on a coordinate, which is typed. Returns
// what applySetting returns.
function stepSetting(config, path, direction) {
  var current = normalize(config)
  var rule = FIELD_RULES[path]
  if (!rule) return { config: current, problem: { path: path } }
  if (rule.kind === "switches" || rule.kind === "search" || (rule.kind === "number" && !rule.step))
    return { config: current, problem: null }
  var value = settingField(current, path).value
  var sign = direction < 0 ? -1 : 1
  var options = optionsOf(rule, value)
  if (options) {
    var index = options.indexOf(value) + sign
    return applySetting(current, path, options[Math.max(0, Math.min(options.length - 1, index))])
  }
  if (rule.kind === "time") {
    var minutes = minutesOf(value) + sign * rule.step
    return applySetting(current, path, timeOf(Math.max(0, Math.min(MINUTES_IN_DAY - 1, minutes))))
  }
  // To the tenth of a degree, without the binary fractions' noise.
  var stepped = Math.round((value + sign * rule.step) * 10) / 10
  if (rule.whole) stepped = Math.round(stepped)
  return applySetting(current, path, Math.max(rule.min, Math.min(rule.max, stepped)))
}

// Enter or Space on a choice: the next option, the first again after the
// last; the other one of two; a switch turned over. Returns what
// applySetting returns; a number is refused.
function cycleSetting(config, path) {
  var current = normalize(config)
  var rule = FIELD_RULES[path]
  var value = rule ? settingField(current, path).value : undefined
  var options = rule ? optionsOf(rule, value) : null
  if (!options) return { config: current, problem: { path: path } }
  return applySetting(current, path, options[(options.indexOf(value) + 1) % options.length])
}

// A field of the settings view, for the settings as they stand:
//   path     the setting it changes (see applySetting)
//   section  the part of the view it sits in
//   kind     "choice" among its options, "switch", "number", "time", or
//            "switches", a group of switches, a chip each in the view
//   value    the setting's value; for a group of switches, each one's by
//            its key
//   options  a choice's options; a group's keys, its switches' paths being
//            path.key
//   presets  true for a choice among presets (the reminder, the Hijri
//            date's adjustment) or with chips (the location's source):
//            chips in the view, a line under them (fieldNote)
function settingField(config, path) {
  var rule = FIELD_RULES[path]
  var field = {
    path: path,
    section: rule.section,
    kind: rule.kind,
    value: rule.read ? rule.read(config) : readPath(config, path)
  }
  if (rule.kind === "choice") field.options = optionsOf(rule, field.value).slice()
  if (rule.kind === "switches") field.options = rule.toggles.slice()
  if (rule.presets || rule.chips) field.presets = true
  return field
}

// The location's fields: where it comes from; for a city, the search; for
// coordinates, latitude and longitude.
function locationFields(config) {
  var paths = ["location.source"]
  if (config.location.source === "search") paths.push("location.search")
  if (config.location.source === "coordinates") paths.push("location.latitude", "location.longitude")
  return paths.map(function(path) { return settingField(config, path) })
}

// The calculation settings the settings view lists, in order: the method,
// with the custom angles for the Custom method alone, Isha's angle or its
// minutes after Maghrib as it is timed, and the twilight for the Moonsighting
// Committee alone; the Asr school; the high-latitude rule, but for the
// Moonsighting Committee, whose seasonal rules replace it; a shift per time.
// The list follows the settings: read from the file again after an edit by
// hand, it shows the edit.
function calculationFields(config) {
  var current = normalize(config)
  var paths = ["method"]
  if (current.method === "custom") {
    var byMinutes = FIELD_RULES["custom.isha"].read(current) === "interval"
    paths.push("custom.fajrAngle", "custom.isha", byMinutes ? "custom.ishaInterval" : "custom.ishaAngle")
  }
  var seasonal = paramsFor(current).seasonal
  if (seasonal) paths.push("shafaq")
  paths.push("asr")
  if (!seasonal) paths.push("highLatitudeRule")
  for (var i = 0; i < KEYS.length; i++) paths.push("offsets." + KEYS[i])
  return paths.map(function(path) { return settingField(current, path) })
}

// Every field the settings view lists, in order: the location
// (locationFields); the calculation settings (calculationFields); Jumu'a: a
// fixed time or not, and while fixed, the
// time; the display: what the bar shows, Sunrise as the next time, how long
// a prayer that has begun stays in the bar, the prayer names' style, the
// clock; the Hijri date: its adjustment; the notifications: on or off, and
// while on, the times that notify and the reminder. omarchy-shell salat test
// sends a test notification; the view has no button for it.
function settingsFields(config) {
  var current = normalize(config)
  var paths = ["jumua.fixed"]
  if (current.jumua.fixed) paths.push("jumua.time")
  paths.push("display", "includeSunrise", "nowMinutes", "prayerNames", "timeFormat", "hijriAdjustment",
    "notifications.enabled")
  if (current.notifications.enabled) paths.push("notifications.prayers", "notifications.reminderMinutes")
  return locationFields(current).concat(calculationFields(current),
    paths.map(function(path) { return settingField(current, path) }))
}

// ---- the settings view's texts

// A section's title; Jumu'a's, its name in the style the settings choose.
function sectionTitle(section, tr) {
  return section === "jumua" ? label("jumua", tr) : tr.t("settings.section." + section)
}

// A field's name, "Fajr angle"; the prayer names in it in the style the
// settings choose.
function fieldLabel(field, tr) {
  return FIELD_RULES[field.path].label(tr)
}

// A number written the language's way, "17,5"; with its sign, "+5", "-3",
// for a rule that shows it.
function numberText(rule, value, tr) {
  var text = tr.number(value)
  return rule.signed && value > 0 ? "+" + text : text
}

// The name of one of a choice's options: a method's name, "Hanafi", a number
// of minutes or days, "10", "+1", or none; a chip's, the time's name.
function optionLabel(field, option, tr) {
  var rule = FIELD_RULES[field.path]
  if (field.path === "method") return tr.t("method." + option)
  if (field.kind === "switches") return label(option, tr)
  if (rule.presets) return option === 0 && rule.zeroLabel ? rule.zeroLabel(tr) : numberText(rule, option, tr)
  return tr.t("settings." + field.path + "." + option)
}

// A field's value as the view shows it: the option chosen, the number
// written the language's way, "17,5", or the time on the clock the settings
// want, "1:30 PM"; nothing for a switch, whose knob shows it, a group of
// switches, whose chips do, the search, or a coordinate not given yet. A
// shift reads with its sign, "+5", "-3".
function fieldText(field, tr) {
  if (field.kind === "choice") return optionLabel(field, field.value, tr)
  if (field.kind === "time") return formatTimeOfDay(field.value, tr)
  if (field.kind !== "number" || field.value === null) return ""
  return numberText(FIELD_RULES[field.path], field.value, tr)
}

// The unit of a number or of a choice of minutes or days: "°", "min",
// "days".
function fieldUnit(field, tr) {
  var unit = FIELD_RULES[field.path].unit
  if (unit === "degrees") return tr.t("settings.unit.degrees")
  if (unit === "minutes") return tr.t("settings.unit.minutes")
  if (unit === "days") return tr.t("settings.unit.days")
  return ""
}

// The line under a choice among presets or with chips, at the instant now:
// under the location's source, the location in use, or what the source needs
// without one (locationNote); under the reminder, when it comes for the next
// time that notifies (reminderPreview, from the day of prayers, null without
// a location); under the Hijri date's adjustment, the date it gives today,
// "Today: 23 Jumada al-Akhirah 1448 AH", location or not. Nothing under any
// other field.
function fieldNote(field, now, day, config, tr) {
  var rule = FIELD_RULES[field.path]
  return rule.note ? rule.note(now, day, normalize(config), tr) : ""
}

// A label with its unit after it, "Shift (min)".
function withUnit(text, unit, tr) {
  return unit === "" ? text : fill(tr.t("settings.withUnit"), [text, unit])
}

// A field's label over its options, with their unit: "Reminder before each
// prayer (min)".
function fieldHeading(field, tr) {
  return withUnit(fieldLabel(field, tr), fieldUnit(field, tr), tr)
}

// The time a shift's row shows: its time of the day, the shift applied, so
// that the shift's effect shows where it is set (Dhuhr's, on a Friday with a
// fixed Jumu'a time); none without a location, or on a day it does not come
// (beyond the polar circle).
function shiftedTime(day, field, tr) {
  var key = FIELD_RULES[field.path].timeKey
  var rows = day ? day.rows : []
  for (var i = 0; i < rows.length; i++)
    if (rows[i].key === key) return formatTime(rows[i].computed || rows[i].date, tr)
  return formatTime(null, tr)
}

// Over the table of shifts: what it is for, and its columns' headings, the
// time and the shift (its unit after it).
function shiftsTable(tr) {
  return {
    hint: tr.t("settings.offsets.hint"),
    time: tr.t("settings.offsets.time"),
    shift: withUnit(tr.t("settings.offsets.shift"), tr.t("settings.unit.minutes"), tr)
  }
}

// The line under the reminder: when it comes for the next time that
// notifies, and when that time comes, "Asr: reminder at 14:27, prayer at
// 14:37"; without a reminder, that a single notification comes, at the
// time. Nothing with notifications off, without a location, or with no time
// that notifies.
function reminderPreview(day, config, tr) {
  var n = config.notifications
  if (!n.enabled) return ""
  if (n.reminderMinutes === 0) return tr.t("settings.notifications.noReminder")
  if (!day) return ""
  var now = day.now.getTime()
  for (var i = 0; i < day.schedule.length; i++) {
    var entry = day.schedule[i]
    if (entry.date.getTime() <= now || !n.prayers[entry.key]) continue
    var reminder = new Date(entry.date.getTime() - n.reminderMinutes * 60000)
    return fill(tr.t("settings.notifications.preview"),
      [entryLabel(entry, tr), formatTime(reminder, tr), formatTime(entry.date, tr)])
  }
  return ""
}

// Why a value was refused (applySetting's problem): what the field takes,
// "Fajr angle: enter a number from 0 to 30.", "Time on Fridays: enter a time
// such as 1:30 PM."; nothing without a problem, or for a group of switches,
// which takes no value of its own.
function problemText(problem, tr) {
  var rule = problem ? FIELD_RULES[problem.path] : null
  if (!rule || rule.kind === "switches") return ""
  var name = rule.label(tr)
  if (rule.options) return fill(tr.t("settings.problem.choice"), [name])
  if (rule.kind === "time")
    return fill(tr.t("settings.problem.time"), [name, formatTimeOfDay(rule.example, tr)])
  var pattern = rule.whole ? tr.t("settings.problem.whole") : tr.t("settings.problem.number")
  return fill(pattern, [name, tr.number(rule.min), tr.number(rule.max)])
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

// Where the settings' location comes from (LOCATION_SOURCES). Complete
// coordinates are the location, whatever the file says: written by hand in
// the file the plugin creates, which says Omarchy's weather location, or in
// a file from before the source was kept (v0.1), which says none, they are
// coordinates.
function locationSource(location) {
  var source = oneOf(location.source, LOCATION_SOURCES, "omarchy")
  var complete = hasCoordinates({ latitude: coordinate(location.latitude, 90), longitude: coordinate(location.longitude, 180) })
  return source === "omarchy" && complete ? "coordinates" : source
}

// The location in use: the settings' coordinates, a city found by the
// search or coordinates typed, once given; otherwise Omarchy's weather
// location, otherwise none. Never IP geolocation.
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

// The line under the location's source in the settings view: the location
// in use, its name and coordinates, and where it comes from, "In use: Lyon ·
// 45.760, 4.840 (Omarchy weather location)"; without one, what the source
// needs: Omarchy's weather location, a city found, coordinates typed.
//   day  the day of prayers (buildDay), null without a location
function locationNote(day, config, tr) {
  if (day && day.location) {
    var location = day.location
    var coordinates = fill(tr.t("location.coordinates"), [tr.number(location.latitude, 3), tr.number(location.longitude, 3)])
    var place = String(location.name || "").length > 0
      ? fill(tr.t("settings.location.namedPlace"), [location.name, coordinates])
      : coordinates
    if (location.source === "omarchy") place = fill(tr.t("location.weather"), [place])
    return fill(tr.t("settings.location.inUse"), [place])
  }
  if (config.location.source === "search") return tr.t("settings.location.searchFirst")
  if (config.location.source === "coordinates") return tr.t("settings.location.coordinatesFirst")
  return tr.t("settings.location.noWeather")
}

// ---------------------------------------------------------------- city search
//
// The plugin's only network access: Open-Meteo's geocoding (free, no key),
// asked from the settings view once the user has typed a city's name, never
// in the background.

var GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
// Places a search lists, and how long it may take, in seconds.
var SEARCH_COUNT = 10
var SEARCH_SECONDS = 10

// The command a search runs, an argument list for curl, which every Omarchy
// installation has: the text typed, trimmed, a single argument of it,
// encoded, never read by a shell; the places' names asked for in Omarchy's
// language (tr.language, its base language: "pt" for "pt-BR"), English
// without one. null, and so no request, until two characters are typed.
function searchCommand(query, tr) {
  var text = String(query === null || query === undefined ? "" : query).trim()
  if (text.length < 2) return null
  var language = String(tr && tr.language || "en").split(/[-_]/)[0].toLowerCase()
  return ["curl", "--silent", "--max-time", String(SEARCH_SECONDS),
    GEOCODING_URL + "?name=" + encodeURIComponent(text) + "&count=" + SEARCH_COUNT
      + "&language=" + encodeURIComponent(language) + "&format=json"]
}

// A string as given, trimmed; any other value, an empty one.
function trimmedString(value) {
  return typeof value === "string" ? value.trim() : ""
}

// What a search found, from curl's exit code and what it printed:
//   status  "found", places listed; "none", nothing found; "offline", curl
//           could not reach the service (no connection, the name not
//           resolved, too long); "error", the service answered with an
//           error, or with something that is not one of its answers
//   places  each { name, region, country, latitude, longitude }, in the
//           service's order, named in the language asked; a place without
//           its coordinates is left out
function searchAnswer(exitCode, output) {
  if (exitCode !== 0) return { status: "offline", places: [] }
  var json = null
  try {
    json = JSON.parse(String(output || ""))
  } catch (e) {
    json = null
  }
  if (!isObject(json) || json.error === true || (json.results !== undefined && !Array.isArray(json.results)))
    return { status: "error", places: [] }
  var places = []
  var results = json.results || []
  for (var i = 0; i < results.length; i++) {
    var result = isObject(results[i]) ? results[i] : {}
    var place = {
      name: trimmedString(result.name),
      region: trimmedString(result.admin1),
      country: trimmedString(result.country),
      latitude: coordinate(result.latitude, 90),
      longitude: coordinate(result.longitude, 180)
    }
    if (place.name !== "" && hasCoordinates(place)) places.push(place)
  }
  return { status: places.length > 0 ? "found" : "none", places: places }
}

// A place picked among those found: the location in use, by its name and
// coordinates, the search its source. Returns what applySetting returns.
function pickPlace(config, place) {
  var next = normalize(config)
  next.location = { source: "search", name: place.name, latitude: place.latitude, longitude: place.longitude }
  return { config: normalize(next), problem: null }
}

// What the search says under its line, as it goes (state): before two
// characters are typed, what it sends and to whom ("idle"); while it runs
// ("searching"); then nothing found for query, no connection or an error,
// or nothing over the places found ("found").
function searchStatusText(state, query, tr) {
  if (state === "found") return ""
  if (state === "none") return fill(tr.t("settings.location.status.none"), [String(query || "").trim()])
  if (state === "searching" || state === "offline" || state === "error") return tr.t("settings.location.status." + state)
  return tr.t("settings.location.status.idle")
}

// A place found, as the search lists it: its name, and its region and
// country, which tell namesakes apart, "Texas, United States"; the country
// alone for a place without a region.
function placeText(place, tr) {
  var details = place.region !== "" && place.country !== "" && place.region !== place.country
    ? fill(tr.t("settings.location.placeDetails"), [place.region, place.country])
    : place.region || place.country
  return { name: place.name, details: details }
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
    shafaq: config.shafaq,
    offsets: config.offsets
  })
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12)
}

var FRIDAY = 5

// The key of a time's name (label reads it): its own, but Friday's Dhuhr is
// named Jumu'a.
function nameKey(key, date) {
  return key === "dhuhr" && date.getDay() === FRIDAY ? "jumua" : key
}

// A time of the day (time, "HH:MM", as the settings hold it) on the day of
// date.
function atTime(date, time) {
  var minutes = minutesOf(time)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(minutes / 60), minutes % 60)
}

// The day of prayers as seen from the instant `now`:
//   rows      the six times of the civil day (Fajr … Isha), for the panel;
//             each entry is { key, name, date, isPrayer, dayOffset }: key,
//             the time it is (the settings' key, "dhuhr"); name, the key of
//             its name ("jumua" for Friday's Dhuhr); dayOffset, -1, 0 or 1
//             for yesterday's, today's or tomorrow's day of prayers; and
//             computed, the engine's time, when a fixed Jumu'a time
//             replaces it;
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
      var name = nameKey(key, date)
      // A fixed Jumu'a time replaces Friday's Dhuhr, shift and all.
      var fixed = name === "jumua" && config.jumua.fixed
      var entry = { key: key, name: name, date: fixed ? atTime(date, config.jumua.time) : times[key],
        isPrayer: key !== "sunrise", dayOffset: offset }
      if (fixed) entry.computed = times[key]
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
    location: location
  }
}

// ---------------------------------------------------------------- texts
//
// Every text the user sees comes from the plugin's catalogs (i18n/<code>.json)
// through a translation lookup, passed in as `tr`, but for the international
// transliteration of the prayer names (TRANSLITERATION), the same in every
// language, and the AM/PM markers, the format locale's:
//   tr.t(key)               the string for key in the current language
//   tr.tn(key, count)       the plural form of key for count
//   tr.number(n, decimals)  n written with the language's digits and decimal
//                           separator, as Omarchy's clock writes numbers
// omarchy-shell builds it from Omarchy's plugin translation mechanism
// (Language.qml), the tests from the catalog files (test/translations.js);
// the surfaces then hand it to reader, which applies the settings (the
// prayer-name style, the time format) to it.

// A lookup over a single catalog's text, whatever the interface language:
// the Arabic catalog, for the Arabic names style and the Arabic names the
// panel shows beside the others. A plural entry reads its "other" form;
// numbers are written as they are.
function catalogLookup(text) {
  var catalog = null
  try {
    catalog = JSON.parse(String(text || ""))
  } catch (e) {
    catalog = null
  }
  if (!isObject(catalog)) catalog = {}
  function read(key) {
    var value = catalog[key]
    if (isObject(value)) value = value.other
    return typeof value === "string" && value.length > 0 ? value : key
  }
  return {
    t: read,
    tn: function(key) { return read(key) },
    number: function(value, decimals) { return decimals === undefined ? String(value) : Number(value).toFixed(decimals) }
  }
}

// The international transliteration, the same whatever the language.
var TRANSLITERATION = {
  "prayer.fajr": "Fajr", "prayer.sunrise": "Sunrise", "prayer.dhuhr": "Dhuhr", "prayer.asr": "Asr",
  "prayer.maghrib": "Maghrib", "prayer.isha": "Isha", "prayer.jumua": "Jumu'a",
  "prayer.fajr.short": "Faj", "prayer.sunrise.short": "Sun", "prayer.dhuhr.short": "Dhu", "prayer.asr.short": "Asr",
  "prayer.maghrib.short": "Mag", "prayer.isha.short": "Ish", "prayer.jumua.short": "Jum"
}

// Whether a format locale writes times on a 12-hour clock: its short time
// pattern, as Qt gives it, prints an AM/PM marker (Qt's a, A, ap or AP).
// Quoted text is literal, and an opening quote with no closing one runs to
// the end of the pattern, as Qt reads it.
function twelveHourClock(clock) {
  var pattern = clock && typeof clock.pattern === "string" ? clock.pattern : ""
  return /[aA]/.test(pattern.replace(/'[^']*'?/g, ""))
}

// An AM/PM marker as Qt's AP writes it: upper case.
function marker(text, fallback) {
  return (typeof text === "string" && text.length > 0 ? text : fallback).toUpperCase()
}

// The lookup Model's text functions take, as the settings want the texts
// read: the language's, with
//   prayer names  (the prayer.* keys) in the style of the prayerNames
//                 setting: the language's own, the Arabic catalog's, or the
//                 international transliteration;
//   hours         12 or 24, the clock of the timeFormat setting, the format
//                 locale's own when auto;
//   am, pm        the format locale's AM/PM markers;
//   language      Omarchy's language code, "fr", "pt-BR".
// The language lookup omarchy-shell builds (Language.qml) also carries:
//   tr.arabic    the Arabic catalog, whatever the language (catalogLookup)
//   tr.clock     the format locale's clock, as Qt gives it: its short time
//                pattern and its AM/PM markers ({ pattern, am, pm })
//   tr.language  Omarchy's language code
function reader(tr, config) {
  var names = tr
  if (config.prayerNames === "arabic" && tr.arabic) names = tr.arabic
  if (config.prayerNames === "transliteration")
    names = { t: function(key) { return TRANSLITERATION[key] || tr.t(key) } }
  var clock = tr.clock || {}
  var twelve = config.timeFormat === "auto" ? twelveHourClock(clock) : config.timeFormat === "12h"
  return {
    t: function(key) { return key.indexOf("prayer.") === 0 ? names.t(key) : tr.t(key) },
    tn: function(key, count) { return tr.tn(key, count) },
    number: function(value, decimals) { return tr.number(value, decimals) },
    arabic: tr.arabic,
    hours: twelve ? 12 : 24,
    am: marker(clock.am, "AM"),
    pm: marker(clock.pm, "PM"),
    language: tr.language
  }
}

function pad2(n) {
  return n < 10 ? "0" + n : String(n)
}

// Fills the placeholders %1, %2 … of a catalog string, in a single pass.
function fill(text, values) {
  return String(text).replace(/%(\d)/g, function(match, n) {
    var value = values[Number(n) - 1]
    return value === undefined ? match : String(value)
  })
}

// Every digit of a text written with the language's digits.
function localDigits(text, tr) {
  return String(text).replace(/[0-9]/g, function(digit) { return tr.number(Number(digit)) })
}

// "15:42", whatever the language: the notification stamps use it.
function clockTime(date) {
  if (!date) return "--:--"
  return pad2(date.getHours()) + ":" + pad2(date.getMinutes())
}

// A time as Omarchy's clock writes it, in the language's digits: "HH:mm",
// "14:37", on a 24-hour clock; "h:mm AP", "2:37 PM", on a 12-hour one, with
// the format locale's marker (see reader).
function formatTime(date, tr) {
  if (!date || tr.hours !== 12) return localDigits(clockTime(date), tr)
  var hours = date.getHours()
  var time = localDigits((hours % 12 || 12) + ":" + pad2(date.getMinutes()), tr)
  return time + " " + (hours < 12 ? tr.am : tr.pm)
}

// Remaining minutes rounded up: "1 min" until the last moment, never "0 min"
// before the time.
function remainingMinutes(ms) {
  return Math.max(0, Math.ceil(ms / 60000))
}

// Hours and two-digit minutes, "1h05", filled into a catalog pattern.
function hoursAndMinutes(pattern, minutes, tr) {
  return fill(pattern, [tr.number(Math.floor(minutes / 60)), localDigits(pad2(minutes % 60), tr)])
}

// Short form for the bar and the panel's header: "1h05", "12 min".
function formatCountdown(ms, tr) {
  var m = remainingMinutes(ms)
  if (m >= 60) return hoursAndMinutes(tr.t("countdown.short.hours"), m, tr)
  return fill(tr.t("countdown.short.minutes"), [tr.number(m)])
}

// Long form for the tooltip and the command line: a whole phrase, "in 1 h 05
// min", "in 12 minutes", "in less than a minute".
function formatCountdownLong(ms, tr) {
  var m = remainingMinutes(ms)
  if (m >= 60) return hoursAndMinutes(tr.t("countdown.long.hours"), m, tr)
  if (m <= 1) return tr.t("countdown.long.lessThanMinute")
  return fill(tr.tn("countdown.long.minutes", m), [tr.number(m)])
}

function label(key, tr) {
  return tr.t("prayer." + key)
}

// The name of a time of the schedule (buildDay's entry): Jumu'a for
// Friday's Dhuhr.
function entryLabel(entry, tr) {
  return label(entry.name, tr)
}

// The Arabic name the panel's list shows beside a prayer's name, read from
// the Arabic catalog whatever the language; none when the name already reads
// in Arabic (the Arabic interface, the Arabic names style).
function arabicName(key, tr) {
  if (!tr.arabic) return ""
  var arabic = label(key, tr.arabic)
  return arabic === label(key, tr) ? "" : arabic
}

// The bar text, according to the display setting:
//   both       name, time and countdown ("Asr 15:42 · 1h12")
//   time       name and time ("Asr 15:42")
//   countdown  name, a word for "in" and the countdown
// and the name with a word for "now" during the first minutes of a prayer.
function barText(day, config, tr) {
  if (!day) return APP_NAME
  if (day.nowActive) return fill(tr.t("bar.now"), [entryLabel(day.current, tr)])
  if (!day.next) return APP_NAME
  var name = entryLabel(day.next, tr)
  var time = formatTime(day.next.date, tr)
  var countdown = formatCountdown(day.remainingMs, tr)
  if (config.display === "time") return fill(tr.t("bar.time"), [name, time])
  if (config.display === "countdown") return fill(tr.t("bar.countdown"), [name, countdown])
  return fill(tr.t("bar.both"), [name, time, countdown])
}

// The alert color, for the bar label and the panel's countdown: the first
// minutes of a prayer and the last five minutes before one (not sunrise).
function isAlert(day) {
  return day !== null
    && (day.nowActive || (day.next !== null && day.next.isPrayer && day.remainingMs <= 5 * 60000))
}

function tooltipText(day, tr) {
  if (!day) return tr.t("tooltip.noLocation")
  if (!day.next) return ""
  return fill(tr.t("tooltip.next"),
    [entryLabel(day.next, tr), formatTime(day.next.date, tr), formatCountdownLong(day.remainingMs, tr)])
}

// A vertical bar is a narrow column: a short name over a compact countdown,
// or a moon without a location.
function barLines(day, tr) {
  if (!day || !day.next) return [GLYPH_MOON]
  return [tr.t("prayer." + day.next.name + ".short"), formatCountdown(day.remainingMs, tr).replace(/\s+/g, "")]
}

// ---------------------------------------------------------------- panel

// When a time of the schedule comes: "at 14:37", or "tomorrow at 07:08" when
// it belongs to tomorrow's day of prayers. After Isha the panel's list keeps
// today's Fajr: the word tells the two apart. The day of prayers decides, not
// the calendar: far north in summer, an Isha after midnight is still today's,
// the one the list shows.
function whenText(entry, tr) {
  var pattern = entry.dayOffset > 0 ? tr.t("panel.tomorrowAt") : tr.t("panel.at")
  return fill(pattern, [formatTime(entry.date, tr)])
}

// The band along the bottom of the panel's sky window:
//   title      the next prayer's name
//   when       when it comes
//   countdown  the time remaining, the bar's short form
// or, while a prayer has just begun (begun):
//   title      "Time for Asr"
//   following  the prayer after it and when it comes, on a line of its own
// and the panel's title alone without a location, or on a day with no time
// to come (beyond the polar circle).
function panelHeader(day, tr) {
  var header = { title: "", when: "", countdown: "", following: "", begun: false, alert: isAlert(day) }
  if (!day || !day.next) {
    header.title = tr.t("panel.title")
  } else if (day.nowActive) {
    header.begun = true
    header.title = fill(tr.t("panel.now"), [entryLabel(day.current, tr)])
    header.following = fill(tr.t("panel.following"),
      [entryLabel(day.next, tr), whenText(day.next, tr)])
  } else {
    header.title = entryLabel(day.next, tr)
    header.when = whenText(day.next, tr)
    header.countdown = formatCountdown(day.remainingMs, tr)
  }
  return header
}

// ---------------------------------------------------------------- Hijri date

// The Hijri date of date's civil day, from its first minute to its last:
// { year, month (1 to 12), day }. The Umm al-Qura calendar from 1343 to 1500
// AH (August 1924 to November 2077), the tabular Islamic calendar outside it;
// moved by the hijriAdjustment setting's days: with +1, the date Umm al-Qura
// gives the next day.
function hijriDate(date, config) {
  return Hijri.fromCivil(date.getFullYear(), date.getMonth() + 1, date.getDate() + config.hijriAdjustment)
}

// The Hijri date of date's civil day as the panel writes it, "23 Jumada
// al-Akhirah 1448 AH": the month's name in the interface language, whatever
// the prayer names' style, the numbers in the language's digits.
function hijriText(date, config, tr) {
  var hijri = hijriDate(date, config)
  return fill(tr.t("panel.hijriDate"), [tr.number(hijri.day), tr.t("hijri.month." + hijri.month), tr.number(hijri.year)])
}

// ---------------------------------------------------------------- sky window

// The sky's colors by the sun's altitude, at the zenith and at the horizon:
// deep night, dawn twilight, daylight, dusk, as the panel header's prototype
// chose them. A natural palette, the same whatever the Omarchy theme.
var SKY_COLORS = [
  { altitude: -90, zenith: "#0b0c14", horizon: "#12131d" },
  { altitude: -18, zenith: "#0d0f1c", horizon: "#1a1b2e" },
  { altitude: -12, zenith: "#121530", horizon: "#2a2850" },
  { altitude: -6, zenith: "#1c2048", horizon: "#53406f" },
  { altitude: -2, zenith: "#2a3263", horizon: "#a35f7c" },
  { altitude: 1, zenith: "#34488a", horizon: "#d9845f" },
  { altitude: 6, zenith: "#3f5fa8", horizon: "#e0a46c" },
  { altitude: 15, zenith: "#4870c0", horizon: "#a9b9d8" },
  { altitude: 90, zenith: "#3d6fd6", horizon: "#8ab4f0" }
]

// "#rrggbb" a fraction of the way to another, channel by channel.
function blendColor(from, to, fraction) {
  var out = "#"
  for (var i = 1; i < 7; i += 2) {
    var a = parseInt(from.slice(i, i + 2), 16)
    var b = parseInt(to.slice(i, i + 2), 16)
    var channel = Math.round(a + (b - a) * fraction)
    out += (channel < 16 ? "0" : "") + channel.toString(16)
  }
  return out
}

// The sky's two colors for an altitude, blended linearly between the rows
// around it.
function skyColors(altitude) {
  var i = 0
  while (i < SKY_COLORS.length - 2 && altitude > SKY_COLORS[i + 1].altitude) i++
  var low = SKY_COLORS[i]
  var high = SKY_COLORS[i + 1]
  var fraction = Math.max(0, Math.min(1, (altitude - low.altitude) / (high.altitude - low.altitude)))
  return {
    zenith: blendColor(low.zenith, high.zenith, fraction),
    horizon: blendColor(low.horizon, high.horizon, fraction)
  }
}

// The sun shows in the window while it stands above this altitude, in
// degrees: by day and through the first and last of twilight.
var SUN_SHOWS_ABOVE = -3

// The sun's course across the window runs from 40 minutes before sunrise to
// 40 minutes after sunset: 10° of hour angle on either side.
var SUN_COURSE_MARGIN = 10

// Where the sun stands across the window, from its start edge (0) to its end
// edge (1). On a day it does not rise or does not set, its course follows the
// hour angle, solar noon in the middle.
function sunAcross(course) {
  if (isNaN(course.sunsetHourAngle)) return (course.hourAngle + 180) / 360
  var from = -course.sunsetHourAngle - SUN_COURSE_MARGIN
  var to = course.sunsetHourAngle + SUN_COURSE_MARGIN
  return Math.max(0, Math.min(1, (course.hourAngle - from) / (to - from)))
}

// The top of the window stands at least this many degrees above the horizon:
// on the last days before the polar night, a sun that barely rises stays low
// instead of standing at the top.
var SUN_COURSE_LEAST_HEIGHT = 10

// How high the sun stands in the window: from the horizon (0) to the top of
// its course (1), its altitude over the day's highest, both measured from the
// horizon it rises and sets on, so that it stands on the horizon at sunrise
// and Maghrib. Below the horizon it sinks behind the ground, down to -1 where
// it gives way at SUN_SHOWS_ABOVE.
function sunUp(course) {
  var horizon = PrayerTimes.HORIZON
  if (course.altitude < horizon)
    return Math.max(-1, (course.altitude - horizon) / (horizon - SUN_SHOWS_ABOVE))
  return Math.min(1, (course.altitude - horizon) / Math.max(course.highest - horizon, SUN_COURSE_LEAST_HEIGHT))
}

// Where the moon stands in the window by night: its phase is real, its place
// is not (moonrise and moonset are not modelled). It crosses the window over
// the night, from sunset (0) to the next sunrise (1), as hour angles, like
// the sun's course; on a day the sun does not rise or does not set, by the
// hour angle, solar midnight in the middle. Its height is a half-sine arc
// over the night, from the horizon (0) to the top of its course (1).
function moonPosition(course) {
  var sinceNoon = course.hourAngle < 0 ? course.hourAngle + 360 : course.hourAngle
  var across = sinceNoon / 360
  if (!isNaN(course.sunsetHourAngle)) {
    var from = course.sunsetHourAngle
    var to = 360 - course.sunsetHourAngle
    across = Math.max(0, Math.min(1, (sinceNoon - from) / (to - from)))
  }
  return { across: across, up: Math.sin(Math.PI * across) }
}

// The moon's phase at an instant, seen from a latitude: the engine's, and the
// side it is lit on, toward the window's start or end edge so that a
// right-to-left layout mirrors it: a waxing moon is lit on the right north of
// the equator, toward the end edge where the sun has set, and on the left
// south of it.
function moonSeenFrom(date, latitude) {
  var phase = PrayerTimes.moonPhase(date)
  var litRight = phase.waxing === (latitude >= 0)
  return {
    age: phase.age,
    illuminated: phase.illuminated,
    waxing: phase.waxing,
    litSide: litRight ? "end" : "start"
  }
}

// The stars come out as the sky darkens: none while the sun stands above
// STARS_FROM, all of them below STARS_ALL, in proportion in between.
var STARS_FROM = -4
var STARS_ALL = -14

function starsVisible(altitude) {
  return Math.max(0, Math.min(1, (STARS_FROM - altitude) / (STARS_FROM - STARS_ALL)))
}

// The window's fixed star field, the same every night, which the panel
// repeats rather than invents:
//   across      from the window's start edge (0) to its end edge (1)
//   up          from the horizon (0) to the window's top edge (1), clear of
//               the ground's curve
//   brightness  from faint (0.5) to bright (1)
// Drawn from a fixed seed with integer arithmetic (Park and Miller's
// generator), exact in any JavaScript engine: the field is the same in
// omarchy-shell as under node. The seed was picked among the first few
// hundred for a field spread evenly, no two stars crowding each other.
var STAR_FIELD = (function() {
  var seed = 382
  function next() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  var stars = []
  for (var i = 0; i < 26; i++)
    stars.push({ across: next(), up: 0.15 + 0.8 * next(), brightness: 0.5 + 0.5 * next() })
  return stars
})()

// The sky over the location at the day's instant:
//   altitude         the sun's altitude in degrees
//   zenith, horizon  the sky's colors at the top of the window and at its
//                    horizon, for a vertical gradient
//   body             "sun" while the sun stands above SUN_SHOWS_ABOVE,
//                    "moon" otherwise
//   position         where that body stands in the window, as fractions of
//                    the window, so that a right-to-left layout mirrors it:
//                      across  from the start edge (0) to the end edge (1)
//                      up      from the horizon (0) to the top of its
//                              course (1); the sun's, below the horizon,
//                              down to -1
//   moon             the moon's phase while it shows, null by day:
//                      age          a fraction of the lunation, 0 new,
//                                   0.5 full
//                      illuminated  the fraction of its disc that is lit
//                      waxing       true from new moon to full moon
//                      litSide      "end" or "start", the edge its lit side
//                                   faces
//   stars            how visible the stars are, from none (0) to all (1);
//                    where they stand is STAR_FIELD
// null without a location. The sun alone decides, not the method.
function sky(day) {
  if (!day) return null
  var course = PrayerTimes.sunCourse(day.now, day.location.latitude, day.location.longitude)
  var colors = skyColors(course.altitude)
  var sunShows = course.altitude > SUN_SHOWS_ABOVE
  return {
    altitude: course.altitude,
    zenith: colors.zenith,
    horizon: colors.horizon,
    body: sunShows ? "sun" : "moon",
    position: sunShows ? { across: sunAcross(course), up: sunUp(course) } : moonPosition(course),
    moon: sunShows ? null : moonSeenFrom(day.now, day.location.latitude),
    stars: starsVisible(course.altitude)
  }
}

// The label in the window's top end corner: a sun and its altitude in whole
// degrees, " -12°", in the language's digits; the quantity Fajr, sunrise,
// Maghrib and Isha are defined by. The glyph reads left to right, which keeps
// the minus sign before the number in a right-to-left language.
//   skyNow: what sky(day) returns.
function altitudeText(skyNow, tr) {
  if (!skyNow) return ""
  var degrees = Math.round(skyNow.altitude) || 0 // never "-0°"
  return GLYPH_SUN + " " + fill(tr.t("panel.altitude"), [tr.number(degrees)])
}

// The location's name, or its coordinates; Omarchy's weather location says
// where it comes from.
function locationText(location, tr) {
  if (!location) return ""
  var text = String(location.name || "").length > 0
    ? location.name
    : fill(tr.t("location.coordinates"), [tr.number(location.latitude, 3), tr.number(location.longitude, 3)])
  return location.source === "omarchy" ? fill(tr.t("location.weather"), [text]) : text
}

// The method's name and its angles, "Muslim World League (18° / 17°)", and
// the Hanafi Asr when chosen.
function methodLabel(config, tr) {
  var params = paramsFor(config)
  var name = tr.t("method." + params.method)
  var fajr = tr.number(params.fajrAngle)
  var text
  if (params.ishaInterval > 0)
    text = fill(tr.t("method.angleAndInterval"), [name, fajr, tr.number(params.ishaInterval)])
  else if (params.ishaAngle === params.fajrAngle)
    text = fill(tr.t("method.oneAngle"), [name, fajr])
  else
    text = fill(tr.t("method.twoAngles"), [name, fajr, tr.number(params.ishaAngle)])
  return config.asr === "hanafi" ? fill(tr.t("method.hanafi"), [text]) : text
}

var CONFIG_PATH_HINT = "~/.config/salat/config.json"
var WEATHER_COMMAND_HINT = "omarchy-weather-location --set Paris 48.8566,2.3522"

// What to do when no location is set.
function noLocationText(tr) {
  return fill(tr.t("panel.noLocation"), [CONFIG_PATH_HINT, WEATHER_COMMAND_HINT])
}

// ---------------------------------------------------------------- method suggestion

// The method usually followed in a country, by its ISO 3166 code: the
// authority of the country where it has one, the University of Islamic
// Sciences, Karachi across South Asia, ISNA across North America. The
// country is the computer's time zone's (lib/TimeZones.js), not Omarchy's
// format locale, which follows the language (en-US for every English
// speaker, ar-AE for every Arabic one).
var REGION_METHODS = {
  AE: "dubai", AF: "karachi", BD: "karachi", CA: "isna", DZ: "algeria", EG: "egypt", FR: "france12",
  ID: "indonesia", IN: "karachi", IR: "tehran", JO: "jordan", KW: "kuwait", MA: "morocco",
  MY: "malaysia", PK: "karachi", PT: "portugal", QA: "qatar", RU: "russia", SA: "ummalqura",
  SG: "singapore", TN: "tunisia", TR: "turkey", US: "isna"
}

// The time zone the computer is set to is the one /etc/localtime links to:
// timedatectl, which Omarchy's time zone menu runs, points it at the zone's
// file, "../usr/share/zoneinfo/Europe/Paris". The panel reads the link.
var TIME_ZONE_COMMAND = ["readlink", "/etc/localtime"]

// The time zone, "Europe/Paris", from what readlink printed; "" when
// /etc/localtime is not a link to a time zone's file (readlink prints
// nothing then).
function timeZoneOf(output) {
  var match = /\/zoneinfo\/(.+)$/.exec(String(output || "").trim())
  return match ? match[1] : ""
}

// The method the day view suggests to a user who has not chosen one, null
// once one is (the settings' methodConfirmed), for the computer's time zone
// (timeZoneOf):
//   method   the method of the time zone's country, the Muslim World
//            League for a country without one of its own or an unknown
//            zone; Confirm applies it as the "method" setting (applySetting)
//   text     the method suggested, "Suggested method for your region:
//            Diyanet, Turkey (18° / 17°)"
//   note     the method the times use until then, the Muslim World League
//            (an unconfirmed method is always the default one, see
//            normalize), or that the region has none of its own
//   confirm, choose  the buttons' texts, Confirm and Choose another, which
//            opens the method in the settings view
function methodSuggestion(config, tr, timeZone) {
  if (config.methodConfirmed) return null
  var regional = REGION_METHODS[TimeZones.countryOf(timeZone)] || null
  var suggested = normalize(config)
  suggested.method = regional || DEFAULT_METHOD
  return {
    method: suggested.method,
    text: fill(regional ? tr.t("suggestion.region") : tr.t("suggestion.anywhere"), [methodLabel(suggested, tr)]),
    note: regional ? fill(tr.t("suggestion.meanwhile"), [methodLabel(config, tr)]) : tr.t("suggestion.noRegion"),
    confirm: tr.t("suggestion.confirm"),
    choose: tr.t("suggestion.choose")
  }
}

// ---------------------------------------------------------------- command line

// omarchy-shell salat next
function commandNext(day, tr) {
  if (!day) return tr.t("command.noLocation")
  if (!day.next) return tr.t("command.unknown")
  return fill(tr.t("command.next"),
    [entryLabel(day.next, tr), formatTime(day.next.date, tr), formatCountdownLong(day.remainingMs, tr)])
}

// omarchy-shell salat today
function commandToday(day, tr) {
  if (!day) return tr.t("command.noLocation")
  return day.rows.map(function(row) {
    return fill(tr.t("command.time"), [entryLabel(row, tr), formatTime(row.date, tr)])
  }).join("  ")
}

// ---------------------------------------------------------------- notifications

function localDayKey(date) {
  return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate())
}

// The time is part of the stamp: if a setting moves a prayer, it is a new
// announcement, not one already made.
function announceStamp(entry) {
  return localDayKey(entry.date) + ":" + entry.key + ":" + clockTime(entry.date)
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

// The notification the service sends on omarchy-shell salat test: the next
// time of the day, as its announcement would read, said to be a test; Asr at
// the instant now without a location. Sent whatever the notification
// settings, since it was asked for.
function testAlert(day, now) {
  var entry = day && day.next ? day.next : { key: "asr", name: "asr", date: now, isPrayer: true, dayOffset: 0 }
  return { kind: "test", entry: entry, stamp: "", minutes: 0 }
}

// Headline, body and glyph of a notification.
function notificationText(alert, tr) {
  var entry = alert.entry
  var sunrise = entry.key === "sunrise"
  var name = entryLabel(entry, tr)
  var time = formatTime(entry.date, tr)
  var message
  if (alert.kind === "reminder") {
    message = {
      headline: fill(tr.tn("notification.reminder.headline", alert.minutes), [name, tr.number(alert.minutes)]),
      body: sunrise
        ? fill(tr.t("notification.reminder.sunrise"), [time])
        : fill(tr.t("notification.reminder.prayer"), [name, time])
    }
  } else {
    // The time's announcement, or the test's, which reads like it but says
    // it is a test.
    message = { headline: fill(tr.t("notification.time.headline"), [name, time]) }
    if (alert.kind === "test") message.body = tr.t("notification.test")
    // At sunrise, the time for Fajr is over.
    else if (sunrise) message.body = fill(tr.t("notification.time.sunrise"), [label("fajr", tr)])
    else message.body = tr.t("notification.time.prayer")
  }
  message.glyph = sunrise ? GLYPH_SUN : GLYPH_MOON
  return message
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
    configDir: configDir, stateDir: stateDir, weatherLocationPath: weatherLocationPath,
    defaults: defaults, normalize: normalize, parseConfig: parseConfig,
    serializeConfig: serializeConfig, parseWeatherLocation: parseWeatherLocation,
    applySetting: applySetting, stepSetting: stepSetting, cycleSetting: cycleSetting,
    startsNumber: startsNumber, calculationFields: calculationFields, settingsFields: settingsFields,
    sectionTitle: sectionTitle, fieldLabel: fieldLabel, optionLabel: optionLabel, fieldText: fieldText,
    fieldUnit: fieldUnit, fieldHeading: fieldHeading, fieldNote: fieldNote, problemText: problemText,
    reminderPreview: reminderPreview,
    shiftedTime: shiftedTime, shiftsTable: shiftsTable,
    effectiveLocation: effectiveLocation, locationText: locationText, searchCommand: searchCommand,
    searchAnswer: searchAnswer, placeText: placeText, pickPlace: pickPlace, searchStatusText: searchStatusText,
    catalogLookup: catalogLookup, reader: reader, barLines: barLines, commandNext: commandNext, commandToday: commandToday,
    panelHeader: panelHeader, noLocationText: noLocationText, sky: sky, skyColors: skyColors,
    STAR_FIELD: STAR_FIELD,
    altitudeText: altitudeText, hijriDate: hijriDate, hijriText: hijriText,
    paramsFor: paramsFor, methodLabel: methodLabel, methodSuggestion: methodSuggestion, timeZoneOf: timeZoneOf, buildDay: buildDay,
    formatTime: formatTime,
    label: label, arabicName: arabicName, barText: barText, isAlert: isAlert, tooltipText: tooltipText,
    announceStamp: announceStamp, dueAlerts: dueAlerts, testAlert: testAlert,
    notificationText: notificationText, trimFired: trimFired,
    parseFired: parseFired, serializeFired: serializeFired
  }
}
