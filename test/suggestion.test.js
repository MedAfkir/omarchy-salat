// The method suggested from the user's region, through Model (lib/Model.js):
// a new user starts on the Muslim World League and is offered the method of
// the country of the computer's time zone, applied once confirmed.
// test/run.js pins the Europe/Paris time zone before loading this file; the
// time zone the suggestion reads is given to Model, as the panel reads it.

const assert = require("assert")
const { load } = require("./qmljs")
const { lookup } = require("./translations")

const Model = load("lib/Model.js")

function suggestion(timeZone, settings, language) {
  const current = settings || Model.defaults()
  return Model.methodSuggestion(current, Model.reader(lookup(language || "en"), current), timeZone)
}

// A time zone of each country with a method of its own, and that method;
// every zone of a country with several.
const REGIONS = [
  ["Europe/Istanbul", "turkey"],
  ["Asia/Jakarta", "indonesia"],
  ["Asia/Makassar", "indonesia"],
  ["Asia/Kuala_Lumpur", "malaysia"],
  ["Asia/Kuching", "malaysia"],
  ["Asia/Karachi", "karachi"],
  ["Asia/Riyadh", "ummalqura"],
  ["Africa/Cairo", "egypt"],
  ["Europe/Paris", "france12"],
  ["America/New_York", "isna"],
  ["America/Indiana/Knox", "isna"],
  ["America/Los_Angeles", "isna"],
  ["Pacific/Honolulu", "isna"],
  ["Africa/Casablanca", "morocco"],
  ["Africa/Algiers", "algeria"],
  ["Africa/Tunis", "tunisia"],
  ["Asia/Tehran", "tehran"],
  ["Asia/Dubai", "dubai"],
  ["Asia/Qatar", "qatar"],
  ["Asia/Kuwait", "kuwait"],
  ["Asia/Singapore", "singapore"],
  ["Europe/Moscow", "russia"],
  ["Asia/Vladivostok", "russia"],
  ["Asia/Amman", "jordan"],
  ["Europe/Lisbon", "portugal"],
  ["Atlantic/Azores", "portugal"],
  ["America/Toronto", "isna"],
  ["America/Vancouver", "isna"],
  ["Asia/Kolkata", "karachi"],
  ["Asia/Dhaka", "karachi"],
  ["Asia/Kabul", "karachi"]
]

// Former names, which timedatectl still lists and Omarchy's time zone menu
// offers.
const FORMER_NAMES = [
  ["Asia/Calcutta", "karachi"],
  ["Asia/Istanbul", "turkey"],
  ["Turkey", "turkey"],
  ["Iran", "tehran"],
  ["US/Eastern", "isna"],
  ["America/Montreal", "isna"]
]

module.exports = function run(report) {
  // ---- every country with a method of its own, and others without
  for (const [zone, method] of REGIONS.concat(FORMER_NAMES))
    assert.strictEqual(suggestion(zone).method, method, zone)
  // Kuwait (in REGIONS) and Bahrain keep their own countries, though the
  // time zone database now makes their zones Riyadh's and Qatar's.
  for (const zone of ["Europe/Berlin", "Europe/London", "Asia/Bahrain", "Etc/UTC", "UTC", "WET", "", undefined])
    assert.strictEqual(suggestion(zone).method, "mwl", `${zone}: no method of its own`)
  // The country decides, not Omarchy's language.
  for (const language of ["en", "fr", "ar", "tr"]) {
    assert.strictEqual(suggestion("Europe/Paris", null, language).method, "france12", language)
    assert.strictEqual(suggestion("Africa/Casablanca", null, language).method, "morocco", language)
  }
  report(`suggestion: ${REGIONS.length} time zones of countries with a method of their own, and former names; `
    + "the Muslim World League elsewhere; whatever the language")

  // ---- the time zone, read from the link /etc/localtime, as timedatectl
  // (Omarchy's time zone menu) writes it
  assert.strictEqual(Model.timeZoneOf("../usr/share/zoneinfo/Asia/Karachi\n"), "Asia/Karachi")
  assert.strictEqual(Model.timeZoneOf("/usr/share/zoneinfo/America/Indiana/Knox\n"), "America/Indiana/Knox")
  assert.strictEqual(suggestion(Model.timeZoneOf("../usr/share/zoneinfo/Asia/Karachi\n")).method, "karachi")
  // Not a link (readlink prints nothing), or not to a time zone: none, and
  // the Muslim World League.
  assert.strictEqual(Model.timeZoneOf(""), "")
  assert.strictEqual(Model.timeZoneOf("/etc/static/localtime\n"), "")
  assert.strictEqual(suggestion(Model.timeZoneOf("")).method, "mwl")
  report("suggestion: the time zone read from /etc/localtime; none when it is not a link to one")

  // ---- a new user: the Muslim World League until a method is confirmed
  const en = Model.reader(lookup("en"), Model.defaults())
  const start = Model.defaults()
  assert.strictEqual(Model.methodLabel(start, en), "Muslim World League (18° / 17°)", "the times use it")
  assert.strictEqual(suggestion("Europe/Istanbul", start).method, "turkey")
  // The file the service writes on its first run keeps it unconfirmed.
  const firstFile = Model.parseConfig(Model.serializeConfig(Model.defaults()))
  assert.strictEqual(suggestion("Europe/Istanbul", firstFile).method, "turkey", "the first file written")
  // Other settings changed meanwhile confirm nothing.
  const hanafi = Model.applySetting(start, "asr", "hanafi").config
  assert.strictEqual(suggestion("Europe/Istanbul", hanafi).method, "turkey", "the Asr school changed")
  report("suggestion: a new user is on the Muslim World League, and offered their region's method")

  // ---- Confirm applies the method suggested, which is never offered again
  const confirmed = Model.applySetting(start, "method", suggestion("Europe/Istanbul", start).method)
  assert.strictEqual(confirmed.problem, null)
  assert.strictEqual(confirmed.config.method, "turkey")
  assert.strictEqual(Model.methodLabel(confirmed.config, en), "Diyanet, Turkey (18° / 17°)")
  assert.strictEqual(suggestion("Europe/Istanbul", confirmed.config), null)
  const reread = Model.parseConfig(Model.serializeConfig(confirmed.config))
  assert.strictEqual(reread.method, "turkey")
  assert.strictEqual(suggestion("Europe/Istanbul", reread), null, "once written and read back")
  assert.strictEqual(suggestion("Europe/Berlin", reread), null, "wherever the computer goes later")
  // Confirming the Muslim World League itself, for a region without a method.
  const kept = Model.applySetting(start, "method", suggestion("Europe/Berlin", start).method).config
  assert.strictEqual(kept.method, "mwl")
  assert.strictEqual(suggestion("Europe/Berlin", Model.parseConfig(Model.serializeConfig(kept))), null)
  // Choose another: a method chosen in the settings view, from the list, a
  // step of the keyboard or Enter, is confirmed as well.
  const chosen = [
    Model.applySetting(start, "method", "egypt").config,
    Model.stepSetting(start, "method", 1).config,
    Model.cycleSetting(start, "method").config
  ]
  for (const settings of chosen) {
    assert.notStrictEqual(settings.method, "mwl")
    assert.strictEqual(suggestion("Europe/Istanbul", settings), null, settings.method)
  }
  report("suggestion: Confirm applies it, and a method chosen in the settings counts as confirmed")

  // ---- a settings file from v0.1, which had no suggestion: its method was
  // chosen, and is kept
  const v01 = Model.parseConfig(V01_FILE)
  assert.strictEqual(v01.method, "france12")
  assert.strictEqual(suggestion("America/New_York", v01), null)
  assert.strictEqual(suggestion("America/New_York", Model.parseConfig(Model.serializeConfig(v01))), null, "once written again")
  // The Muslim World League chosen in v0.1 as well.
  assert.strictEqual(suggestion("Europe/Istanbul", Model.parseConfig('{"method": "mwl"}')), null)
  // A file without a method, or with one Salat does not know, has none
  // chosen.
  assert.strictEqual(suggestion("Europe/Istanbul", Model.parseConfig('{"asr": "hanafi"}')).method, "turkey")
  const unknown = Model.parseConfig('{"method": "atlantis"}')
  assert.strictEqual(unknown.method, "mwl")
  assert.strictEqual(suggestion("Europe/Istanbul", unknown).method, "turkey")
  // A method written by hand in the file the service created is chosen too.
  const byHand = Model.parseConfig(Model.serializeConfig(Model.defaults()).replace('"method": "mwl"', '"method": "egypt"'))
  assert.strictEqual(byHand.method, "egypt")
  assert.strictEqual(suggestion("Europe/Istanbul", byHand), null)
  report("suggestion: a v0.1 file keeps its method and shows none; so does a method written by hand")

  // ---- what the day view says, in English, French and Arabic: the method
  // suggested, the one the times use meanwhile, and the two buttons
  const says = (zone, language, settings) => {
    const s = suggestion(zone, settings || start, language)
    return [s.text, s.note, s.confirm, s.choose]
  }
  assert.deepStrictEqual(says("Europe/Istanbul", "en"), [
    "Suggested method for your region: Diyanet, Turkey (18° / 17°)",
    "Used until you confirm: Muslim World League (18° / 17°)",
    "Confirm", "Choose another"])
  assert.deepStrictEqual(says("Europe/Paris", "fr"), [
    "Méthode suggérée pour votre région : Musulmans de France (12°)",
    "En attendant votre confirmation : Ligue islamique mondiale (18° / 17°)",
    "Confirmer", "En choisir une autre"])
  assert.deepStrictEqual(says("Asia/Dubai", "ar"), [
    "الطريقة المقترحة لمنطقتك: دبي (18.2°)",
    "المستخدمة إلى حين التأكيد: رابطة العالم الإسلامي (18° / 17°)",
    "تأكيد", "اختيار طريقة أخرى"])
  // A region without a method of its own: the Muslim World League, which
  // the times use already.
  assert.deepStrictEqual(says("Europe/Berlin", "en"), [
    "Suggested method: Muslim World League (18° / 17°)",
    "No method is known for your region.",
    "Confirm", "Choose another"])
  assert.deepStrictEqual(says("Europe/Berlin", "fr").slice(0, 2), [
    "Méthode suggérée : Ligue islamique mondiale (18° / 17°)",
    "Aucune méthode n'est connue pour votre région."])
  assert.deepStrictEqual(says("Europe/Berlin", "ar").slice(0, 2), [
    "الطريقة المقترحة: رابطة العالم الإسلامي (18° / 17°)",
    "لا تُعرف طريقة خاصة بمنطقتك."])
  // The Hanafi Asr chosen meanwhile goes with the method confirmed.
  assert.strictEqual(says("Europe/Istanbul", "en", hanafi)[0],
    "Suggested method for your region: Diyanet, Turkey (18° / 17°) · Hanafi Asr")
  report("suggestion: what the day view says, in English, French and Arabic")
}

// The example settings file v0.1 shipped (config.example.json at 34a412c).
const V01_FILE = `{
  "location": { "name": "Paris", "latitude": 48.8566, "longitude": 2.3522 },
  "method": "france12",
  "custom": { "fajrAngle": 12, "ishaAngle": 12, "ishaInterval": 0 },
  "asr": "shafi",
  "highLatitudeRule": "middleOfTheNight",
  "offsets": { "fajr": 0, "sunrise": 0, "dhuhr": 0, "asr": 0, "maghrib": 0, "isha": 0 },
  "display": "both",
  "includeSunrise": true,
  "nowMinutes": 10,
  "notifications": {
    "enabled": true,
    "reminderMinutes": 0,
    "prayers": { "fajr": true, "sunrise": false, "dhuhr": true, "asr": true, "maghrib": true, "isha": true }
  }
}`
