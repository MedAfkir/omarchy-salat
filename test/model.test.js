// Model tests (lib/Model.js): settings, the day of prayers, texts and
// notifications. test/run.js pins the Europe/Paris time zone before loading
// this file.

const assert = require("assert")
const fs = require("fs")
const path = require("path")
const { load } = require("./qmljs")

const Model = load("lib/Model.js")

const PARIS = { name: "Paris", latitude: 48.8566, longitude: 2.3522 }

function config(overrides) {
  return Model.normalize(Object.assign(Model.defaults(), overrides || {}))
}

function at(y, m, d, h, min, s) {
  return new Date(y, m - 1, d, h, min, s || 0)
}

function readRepoFile(name) {
  return fs.readFileSync(path.join(__dirname, "..", name), "utf8")
}

module.exports = function run(report) {
  // ---- plugin identity
  const manifest = JSON.parse(readRepoFile("manifest.json"))
  assert.strictEqual(manifest.id, "io.github.medafkir.salat")
  assert.strictEqual(Model.PLUGIN_ID, manifest.id, "manifest and Model declare the same id")
  assert.strictEqual(Model.IPC_TARGET, "salat")
  report("identity: final plugin id in the manifest and in Model, service IPC target salat")

  // ---- settings
  const d = Model.defaults()
  assert.deepStrictEqual(Model.normalize({}), d)
  assert.strictEqual(Model.parseConfig("{ not json"), null)
  assert.strictEqual(Model.parseConfig('{"method": "unknown"}').method, "france12")
  assert.strictEqual(Model.parseConfig('{"offsets": {"fajr": 500}}').offsets.fajr, 60)
  assert.strictEqual(Model.parseConfig('{"location": {"latitude": 200, "longitude": 2}}').location.latitude, null)
  assert.strictEqual(Model.parseConfig('{"notifications": {"prayers": {"asr": false}}}').notifications.prayers.asr, false)
  assert.strictEqual(Model.parseConfig('{"notifications": {"prayers": {"asr": false}}}').notifications.prayers.isha, true)
  // The README's example is a complete and valid settings file.
  const example = readRepoFile("config.example.json")
  const parsedExample = Model.parseConfig(example)
  assert.deepStrictEqual(Object.keys(parsedExample).sort(), Object.keys(d).sort())
  assert.deepStrictEqual(parsedExample, Model.normalize(JSON.parse(example)))
  assert.strictEqual(parsedExample.location.name, "Paris")
  const roundTrip = Model.parseConfig(Model.serializeConfig(config({ method: "mwl", asr: "hanafi" })))
  assert.strictEqual(roundTrip.method, "mwl")
  assert.strictEqual(roundTrip.asr, "hanafi")
  report("settings: defaults, bounds, invalid JSON")

  // ---- location
  const weather = Model.parseWeatherLocation('{"name":"Lyon","latitude":45.76,"longitude":4.84}')
  assert.strictEqual(Model.effectiveLocation(config(), weather).source, "omarchy")
  assert.strictEqual(Model.effectiveLocation(config({ location: PARIS }), weather).name, "Paris")
  assert.strictEqual(Model.effectiveLocation(config(), null), null)
  assert.strictEqual(Model.parseWeatherLocation('{"name":"Malibu"}'), null)
  assert.strictEqual(Model.locationText({ name: "", latitude: 48.85661, longitude: 2.35222 }), "48.857, 2.352")
  report("location: settings first, then Omarchy's weather location, never IP")

  // ---- day of prayers
  const cfg = config({ location: PARIS })
  const loc = Model.effectiveLocation(cfg, null)
  assert.strictEqual(Model.buildDay(at(2026, 11, 30, 14, 0), cfg, null), null)

  const afternoon = Model.buildDay(at(2026, 11, 30, 14, 0), cfg, loc)
  assert.deepStrictEqual(afternoon.rows.map((r) => r.key), Model.KEYS)
  assert.strictEqual(afternoon.next.key, "asr")
  assert.strictEqual(afternoon.current.key, "dhuhr")
  assert.ok(afternoon.rows.every((r, i, all) => i === 0 || r.date > all[i - 1].date), "times in order")
  assert.match(Model.barText(afternoon, cfg), /^Asr \d\d:\d\d · \d+ min$/)
  assert.match(Model.barText(afternoon, config({ location: PARIS, display: "time" })), /^Asr \d\d:\d\d$/)
  assert.match(Model.barText(afternoon, config({ location: PARIS, display: "countdown" })), /^Asr dans \d+ min$/)

  const night = Model.buildDay(at(2026, 11, 30, 23, 30), cfg, loc)
  assert.strictEqual(night.next.key, "fajr")
  assert.strictEqual(night.next.dayOffset, 1)
  assert.strictEqual(night.next.date.getDate(), 1)

  const morning = Model.buildDay(at(2026, 11, 30, 8, 0), cfg, loc)
  assert.strictEqual(morning.next.key, "sunrise")
  const noSunrise = config({ location: PARIS, includeSunrise: false })
  assert.strictEqual(Model.buildDay(at(2026, 11, 30, 8, 0), noSunrise, loc).next.key, "dhuhr")

  const asr = afternoon.next.date
  const justAfter = Model.buildDay(new Date(asr.getTime() + 5 * 60000), cfg, loc)
  assert.strictEqual(Model.barText(justAfter, cfg), "Asr · maintenant")
  const later = Model.buildDay(new Date(asr.getTime() + 11 * 60000), cfg, loc)
  assert.strictEqual(later.next.key, "maghrib")
  assert.notStrictEqual(Model.barText(later, cfg), "Asr · maintenant")
  report("day: next prayer, past midnight, sunrise, \"now\" state")

  // ---- texts
  assert.strictEqual(Model.formatCountdown(65 * 60000), "1h05")
  assert.strictEqual(Model.formatCountdown(30000), "1 min")
  assert.strictEqual(Model.formatCountdown(12 * 60000 - 1), "12 min")
  assert.strictEqual(Model.formatCountdownLong(65 * 60000), "dans 1 h 05")
  assert.strictEqual(Model.formatCountdownLong(30000), "dans moins d'une minute")
  assert.strictEqual(Model.formatDateLong(at(2026, 11, 30, 12, 0)), "lundi 30 novembre 2026")
  assert.strictEqual(Model.formatDateLong(at(2026, 12, 1, 12, 0)), "mardi 1er décembre 2026")
  assert.strictEqual(Model.methodLabel(config({ method: "custom", custom: { fajrAngle: 15, ishaAngle: 13.5, ishaInterval: 0 } })),
    "Personnalisée (Fajr 15°, Icha 13,5°)")
  assert.strictEqual(Model.methodLabel(config({ asr: "hanafi" })), "Musulmans de France (12°) · Asr hanafite")
  report("texts: countdown, long date, method label")

  // ---- notifications
  const schedule = afternoon.schedule
  const asrMs = asr.getTime()
  const fire = (offsetSeconds, fired, c) =>
    Model.dueAlerts(schedule, asrMs + offsetSeconds * 1000, c || cfg, fired || [], 90)

  let due = fire(30)
  assert.strictEqual(due.alerts.length, 1)
  assert.strictEqual(due.alerts[0].kind, "time")
  assert.strictEqual(due.alerts[0].entry.key, "asr")
  const stamp = due.alerts[0].stamp
  assert.strictEqual(fire(30, [stamp]).alerts.length, 0, "never the same alert twice")
  assert.deepStrictEqual(fire(600).alerts, [], "missed alert (suspend): no catching up")
  assert.ok(fire(600).silent.indexOf(stamp) !== -1)
  // On startup, the day's past prayers are recorded silently.
  assert.ok(fire(600).silent.length >= 3)

  const noAsr = config({ location: PARIS, notifications: { enabled: true, reminderMinutes: 0, prayers: { asr: false } } })
  assert.strictEqual(fire(30, [], noAsr).alerts.length, 0)
  const off = config({ location: PARIS, notifications: { enabled: false } })
  assert.deepStrictEqual(fire(30, [], off), { alerts: [], silent: [] })

  const remind = config({ location: PARIS, notifications: { enabled: true, reminderMinutes: 10 } })
  due = fire(-9 * 60, [], remind)
  assert.strictEqual(due.alerts.length, 1)
  assert.strictEqual(due.alerts[0].kind, "reminder")
  assert.strictEqual(due.alerts[0].minutes, 9)
  assert.strictEqual(fire(-11 * 60, [], remind).alerts.length, 0, "too early for the reminder")
  assert.strictEqual(fire(-30, [], remind).alerts.length, 0, "30 s before, the alert itself is enough")

  const text = Model.notificationText(fire(30).alerts[0])
  assert.strictEqual(text.body, "C'est l'heure de la prière de l'Asr.")
  assert.match(text.headline, /^Asr · \d\d:\d\d$/)
  assert.match(Model.notificationText(fire(-9 * 60, [], remind).alerts[0]).body, /^Prière de l'Asr à \d\d:\d\d\.$/)

  const many = Array.from({ length: 100 }, (_, i) => "s" + i)
  assert.strictEqual(Model.parseFired(Model.serializeFired(many)).length, 40)
  assert.deepStrictEqual(Model.parseFired("not json"), [])
  report("notifications: on time, reminder, no duplicates and no burst after suspend")
}
