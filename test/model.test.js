// Model tests (lib/Model.js): settings, the day of prayers, texts and
// notifications. test/run.js pins the Europe/Paris time zone before loading
// this file.

const assert = require("assert")
const fs = require("fs")
const path = require("path")
const { load } = require("./qmljs")
const { lookup, readCatalog } = require("./translations")

const Model = load("lib/Model.js")

const en = lookup("en")
const fr = lookup("fr")
const ar = lookup("ar")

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
  assert.strictEqual(justAfter.nowActive, true)
  assert.strictEqual(justAfter.current.key, "asr")
  const later = Model.buildDay(new Date(asr.getTime() + 11 * 60000), cfg, loc)
  assert.strictEqual(later.next.key, "maghrib")
  assert.strictEqual(later.nowActive, false)
  report("day: next prayer, past midnight, sunrise, \"now\" state")

  // ---- bar label, in each language
  // 30 November 2026 in Paris: Sunrise 08:21, Asr 14:37 (the engine's times).
  assert.strictEqual(Model.barText(morning, cfg, en), "Sunrise 08:21 · 21 min")
  assert.strictEqual(Model.barText(morning, cfg, fr), "Chourouq 08:21 · 21 min")
  assert.strictEqual(Model.barText(morning, cfg, ar), "الشروق 08:21 · 21 د")
  const timeOnly = config({ location: PARIS, display: "time" })
  const countdownOnly = config({ location: PARIS, display: "countdown" })
  assert.strictEqual(Model.barText(afternoon, timeOnly, en), "Asr 14:37")
  assert.strictEqual(Model.barText(afternoon, countdownOnly, en), "Asr in 37 min")
  assert.strictEqual(Model.barText(afternoon, countdownOnly, fr), "Asr dans 37 min")
  assert.strictEqual(Model.barText(afternoon, countdownOnly, ar), "العصر بعد 37 د")
  assert.strictEqual(Model.barText(justAfter, cfg, en), "Asr · now")
  assert.strictEqual(Model.barText(justAfter, cfg, fr), "Asr · maintenant")
  assert.strictEqual(Model.barText(justAfter, cfg, ar), "العصر · الآن")
  const dawn = Model.buildDay(at(2026, 11, 30, 5, 55), cfg, loc)
  assert.strictEqual(Model.barText(dawn, cfg, en), "Fajr 07:05 · 1h10")
  assert.strictEqual(Model.barText(dawn, cfg, ar), "الفجر 07:05 · 1 س 10 د")
  assert.strictEqual(Model.barText(null, cfg, ar), "Salat", "the plugin's name, untranslated")
  report("bar label: English, French, Arabic")

  // ---- tooltip
  assert.strictEqual(Model.tooltipText(afternoon, en), "Asr at 14:37, in 37 minutes")
  assert.strictEqual(Model.tooltipText(afternoon, fr), "Asr à 14:37, dans 37 minutes")
  assert.strictEqual(Model.tooltipText(afternoon, ar), "العصر الساعة 14:37، بعد 37 دقيقة")
  assert.strictEqual(Model.tooltipText(dawn, en), "Fajr at 07:05, in 1 h 10 min")
  assert.strictEqual(Model.tooltipText(dawn, fr), "Fajr à 07:05, dans 1 h 10")
  const lastMinute = Model.buildDay(new Date(asr.getTime() - 30000), cfg, loc)
  assert.strictEqual(Model.tooltipText(lastMinute, en), "Asr at 14:37, in less than a minute")
  assert.strictEqual(Model.tooltipText(lastMinute, ar), "العصر الساعة 14:37، بعد أقل من دقيقة")
  // Arabic counts take their own forms: two is a dual, 3 to 10 a plural.
  const before = (minutes) => Model.buildDay(new Date(asr.getTime() - minutes * 60000), cfg, loc)
  assert.strictEqual(Model.tooltipText(before(2), ar), "العصر الساعة 14:37، بعد دقيقتين")
  assert.strictEqual(Model.tooltipText(before(3), ar), "العصر الساعة 14:37، بعد 3 دقائق")
  assert.strictEqual(Model.tooltipText(before(2), fr), "Asr à 14:37, dans 2 minutes")
  assert.strictEqual(Model.tooltipText(null, en), "Salat: no location set. Click to see how to set one.")
  assert.strictEqual(Model.tooltipText(null, fr), "Salat : aucune position. Cliquez pour voir comment la régler.")
  report("tooltip: English, French, Arabic, with plural minutes")

  // ---- panel header: the band along the bottom of the sky window
  const header = (day, tr) => {
    const h = Model.panelHeader(day, tr)
    return [h.title, h.when, h.countdown]
  }
  assert.deepStrictEqual(header(afternoon, en), ["Asr", "at 14:37", "37 min"])
  assert.deepStrictEqual(header(afternoon, fr), ["Asr", "à 14:37", "37 min"])
  assert.deepStrictEqual(header(afternoon, ar), ["العصر", "الساعة 14:37", "37 د"])
  // After Isha the next prayer is tomorrow's Fajr (07:07 on 1 December), while
  // the list below keeps today's (07:05): the header says it is tomorrow's.
  assert.deepStrictEqual(header(night, en), ["Fajr", "tomorrow at 07:07", "7h37"])
  assert.deepStrictEqual(header(night, fr), ["Fajr", "demain à 07:07", "7h37"])
  assert.deepStrictEqual(header(night, ar), ["الفجر", "غدًا الساعة 07:07", "7 س 37 د"])
  // After midnight that Fajr is today's: no "tomorrow".
  const afterMidnight = Model.buildDay(at(2026, 12, 1, 0, 30), cfg, loc)
  assert.deepStrictEqual(header(afterMidnight, en), ["Fajr", "at 07:07", "6h37"])
  assert.deepStrictEqual(header(afterMidnight, fr), ["Fajr", "à 07:07", "6h37"])
  assert.deepStrictEqual(header(afterMidnight, ar), ["الفجر", "الساعة 07:07", "6 س 37 د"])
  // Far north in summer, Isha comes after midnight (00:49 in Stockholm on
  // 20 June): it is still that day's Isha, the one the list shows.
  const stockholm = config({ location: { name: "Stockholm", latitude: 59.3293, longitude: 18.0686 }, method: "mwl" })
  const lateIsha = Model.buildDay(at(2026, 6, 20, 23, 30), stockholm, Model.effectiveLocation(stockholm, null))
  assert.deepStrictEqual(header(lateIsha, en), ["Isha", "at 00:49", "1h19"])
  assert.strictEqual(Model.formatTime(lateIsha.rows[5].date, en), "00:49")
  // In the first minutes of a prayer: "Time for Asr", then the following
  // prayer and its time, tomorrow's once Isha has begun.
  const band = (day, tr) => {
    const h = Model.panelHeader(day, tr)
    return [h.begun, h.title, h.following, h.when, h.countdown]
  }
  assert.deepStrictEqual(band(justAfter, en), [true, "Time for Asr", "Next: Maghrib at 16:57", "", ""])
  assert.deepStrictEqual(band(justAfter, fr), [true, "Asr : c'est l'heure", "Ensuite : Maghrib à 16:57", "", ""])
  assert.deepStrictEqual(band(justAfter, ar), [true, "حان وقت العصر", "التالي: المغرب الساعة 16:57", "", ""])
  const ishaBegun = Model.buildDay(at(2026, 11, 30, 18, 18), cfg, loc)
  assert.deepStrictEqual(band(ishaBegun, en), [true, "Time for Isha", "Next: Fajr tomorrow at 07:07", "", ""])
  assert.deepStrictEqual(band(ishaBegun, fr), [true, "Icha : c'est l'heure", "Ensuite : Fajr demain à 07:07", "", ""])
  assert.deepStrictEqual(band(ishaBegun, ar), [true, "حان وقت العشاء", "التالي: الفجر غدًا الساعة 07:07", "", ""])
  assert.deepStrictEqual(band(afternoon, en), [false, "Asr", "", "at 14:37", "37 min"])
  // No location, or no time to compute beyond the polar circle: the panel's
  // title alone.
  assert.deepStrictEqual(band(null, en), [false, "Prayer times", "", "", ""])
  assert.deepStrictEqual(band(null, fr), [false, "Horaires de prière", "", "", ""])
  assert.deepStrictEqual(band(null, ar), [false, "مواقيت الصلاة", "", "", ""])
  const polar = Model.buildDay(at(2026, 6, 21, 12, 0), cfg, { name: "", latitude: 78.22, longitude: 15.65 })
  assert.strictEqual(polar.next, null)
  assert.deepStrictEqual(band(polar, en), [false, "Prayer times", "", "", ""])
  // The alert color, the bar's and the header's: the last five minutes before
  // a prayer and the first minutes of one; never for sunrise.
  const alertAt = (date) => {
    const day = Model.buildDay(date, cfg, loc)
    const flag = Model.isAlert(day)
    assert.strictEqual(Model.panelHeader(day, en).alert, flag, `header and bar agree at ${date}`)
    return flag
  }
  const fromAsr = (minutes) => new Date(asr.getTime() + minutes * 60000)
  assert.strictEqual(alertAt(fromAsr(-6)), false)
  assert.strictEqual(alertAt(fromAsr(-5)), true)
  assert.strictEqual(alertAt(fromAsr(-1)), true)
  assert.strictEqual(alertAt(fromAsr(5)), true)
  assert.strictEqual(alertAt(fromAsr(11)), false)
  const sunriseDate = morning.next.date
  assert.strictEqual(alertAt(new Date(sunriseDate.getTime() - 3 * 60000)), false)
  assert.strictEqual(Model.isAlert(null), false)
  assert.strictEqual(Model.isAlert(polar), false)
  // All day long, the header's time and countdown are the bar's, and its time
  // the list's unless it is tomorrow's.
  for (let t = at(2026, 11, 30, 0, 0).getTime(); t < at(2026, 12, 1, 0, 0).getTime(); t += 7 * 60000) {
    const day = Model.buildDay(new Date(t), cfg, loc)
    const h = Model.panelHeader(day, en)
    if (h.begun) continue
    const time = h.when.replace(/^(tomorrow )?at /, "")
    assert.strictEqual(Model.barText(day, cfg, en), `${h.title} ${time} · ${h.countdown}`, `bar at ${day.now}`)
    if (h.when.startsWith("tomorrow")) assert.strictEqual(day.next.date.getDate(), 1, `tomorrow at ${day.now}`)
    else assert.strictEqual(Model.formatTime(day.rows.find((r) => r.key === day.next.key).date, en), time, `list at ${day.now}`)
  }
  report("panel header: next prayer, \"tomorrow\" after Isha, a prayer begun, no location, "
    + "alert color, same time and countdown as the bar and the list; English, French, Arabic")

  // ---- panel
  assert.deepStrictEqual(afternoon.rows.map((r) => Model.label(r.key, en)),
    ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"])
  assert.deepStrictEqual(afternoon.rows.map((r) => Model.label(r.key, fr)),
    ["Fajr", "Chourouq", "Dhohr", "Asr", "Maghrib", "Icha"])
  assert.deepStrictEqual(afternoon.rows.map((r) => Model.label(r.key, ar)),
    ["الفجر", "الشروق", "الظهر", "العصر", "المغرب", "العشاء"])
  assert.deepStrictEqual(afternoon.rows.map((r) => Model.formatTime(r.date, ar)),
    ["07:05", "08:21", "12:39", "14:37", "16:57", "18:13"])
  // Beside them, the Arabic names whatever the interface language, read from
  // the Arabic catalog's text.
  const arabicNames = Model.catalogLookup(readRepoFile("i18n/ar.json"))
  assert.deepStrictEqual(afternoon.rows.map((r) => Model.label(r.key, arabicNames)),
    ["الفجر", "الشروق", "الظهر", "العصر", "المغرب", "العشاء"])
  assert.strictEqual(Model.label("asr", Model.catalogLookup("{ not json")), "prayer.asr")

  const lyon = Model.effectiveLocation(config(), weather)
  assert.strictEqual(Model.locationText(loc, en), "Paris")
  assert.strictEqual(Model.locationText(lyon, en), "Lyon (Omarchy weather location)")
  assert.strictEqual(Model.locationText(lyon, fr), "Lyon (position météo d'Omarchy)")
  assert.strictEqual(Model.locationText(lyon, ar), "Lyon (موقع الطقس في Omarchy)")
  const unnamed = { name: "", latitude: 48.85661, longitude: 2.35222 }
  assert.strictEqual(Model.locationText(unnamed, en), "48.857, 2.352")
  assert.strictEqual(Model.locationText(unnamed, fr), "48,857 ; 2,352")
  assert.strictEqual(Model.locationText(unnamed, ar), "48.857، 2.352")

  assert.strictEqual(Model.methodLabel(cfg, en), "Muslims of France (12°)")
  assert.strictEqual(Model.methodLabel(cfg, fr), "Musulmans de France (12°)")
  assert.strictEqual(Model.methodLabel(cfg, ar), "مسلمو فرنسا (12°)")
  assert.strictEqual(Model.methodLabel(config({ method: "mwl" }), en), "Muslim World League (18° / 17°)")
  assert.strictEqual(Model.methodLabel(config({ method: "ummalqura" }), en), "Umm al-Qura, Makkah (18.5° / 90 min)")
  assert.strictEqual(Model.methodLabel(config({ method: "egypt" }), fr),
    "Autorité générale égyptienne de géodésie (19,5° / 17,5°)")
  const custom = config({ method: "custom", custom: { fajrAngle: 15, ishaAngle: 13.5, ishaInterval: 0 } })
  assert.strictEqual(Model.methodLabel(custom, en), "Custom (15° / 13.5°)")
  assert.strictEqual(Model.methodLabel(custom, fr), "Personnalisée (15° / 13,5°)")
  assert.strictEqual(Model.methodLabel(config({ asr: "hanafi" }), en), "Muslims of France (12°) · Hanafi Asr")
  assert.strictEqual(Model.methodLabel(config({ asr: "hanafi" }), fr), "Musulmans de France (12°) · Asr hanafite")
  for (const method of Model.METHOD_KEYS)
    assert.doesNotMatch(Model.methodLabel(config({ method }), en), /^method\./, `${method} has an English name`)

  assert.strictEqual(Model.noLocationText(en),
    "No location set.\n\nSet latitude and longitude in ~/.config/salat/config.json, "
    + "or set Omarchy's weather location:\nomarchy-weather-location --set Paris 48.8566,2.3522")
  assert.match(Model.noLocationText(fr), /^Aucune position configurée\.\n\n.*~\/\.config\/salat\/config\.json.*\nomarchy-weather-location --set Paris 48\.8566,2\.3522$/s)
  assert.match(Model.noLocationText(ar), /^لم يُحدَّد أي موقع\./)
  report("panel: times, location, method, no location; English, French, Arabic")

  // ---- vertical bar: a short name over a compact countdown
  assert.deepStrictEqual(Model.barLines(dawn, en), ["Faj", "1h10"])
  assert.deepStrictEqual(Model.barLines(afternoon, fr), ["Asr", "37min"])
  assert.deepStrictEqual(Model.barLines(afternoon, ar), ["عصر", "37د"])
  // Asr and Isha both start with "الع": the short names tell them apart.
  assert.notStrictEqual(Model.barLines(afternoon, ar)[0], Model.barLines(Model.buildDay(at(2026, 11, 30, 17, 30), cfg, loc), ar)[0])
  // Without a location, a moon glyph and no text.
  assert.deepStrictEqual(Model.barLines(null, en), [""])
  report("vertical bar: short names and compact countdown")

  // ---- command line: omarchy-shell salat next / today
  assert.strictEqual(Model.commandNext(afternoon, en), "Asr 14:37 (in 37 minutes)")
  assert.strictEqual(Model.commandNext(afternoon, fr), "Asr 14:37 (dans 37 minutes)")
  assert.strictEqual(Model.commandNext(afternoon, ar), "العصر 14:37 (بعد 37 دقيقة)")
  assert.strictEqual(Model.commandNext(null, en), "no location set")
  assert.strictEqual(Model.commandNext(null, fr), "aucune position configurée")
  assert.strictEqual(Model.commandToday(afternoon, en),
    "Fajr 07:05  Sunrise 08:21  Dhuhr 12:39  Asr 14:37  Maghrib 16:57  Isha 18:13")
  assert.strictEqual(Model.commandToday(afternoon, ar),
    "الفجر 07:05  الشروق 08:21  الظهر 12:39  العصر 14:37  المغرب 16:57  العشاء 18:13")
  assert.strictEqual(Model.commandToday(null, ar), "لم يُحدَّد أي موقع")
  report("command line: next and today, English, French, Arabic")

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

  const onTime = fire(30).alerts[0]
  const reminder = fire(-9 * 60, [], remind).alerts[0]
  const text = (alert, tr) => {
    const t = Model.notificationText(alert, tr)
    return [t.headline, t.body]
  }
  assert.deepStrictEqual(text(onTime, en), ["Asr · 14:37", "It's time to pray."])
  assert.deepStrictEqual(text(onTime, fr), ["Asr · 14:37", "C'est l'heure de la prière."])
  assert.deepStrictEqual(text(onTime, ar), ["العصر · 14:37", "حان وقت الصلاة."])
  assert.deepStrictEqual(text(reminder, en), ["Asr in 9 minutes", "Asr begins at 14:37."])
  assert.deepStrictEqual(text(reminder, fr), ["Asr dans 9 minutes", "Asr commence à 14:37."])
  assert.deepStrictEqual(text(reminder, ar), ["العصر بعد 9 دقائق", "يحين وقت العصر الساعة 14:37."])
  const sunrise = morning.next
  assert.deepStrictEqual(text({ kind: "time", entry: sunrise, minutes: 0 }, en),
    ["Sunrise · 08:21", "The time for Fajr has ended."])
  assert.deepStrictEqual(text({ kind: "time", entry: sunrise, minutes: 0 }, fr),
    ["Chourouq · 08:21", "Fin du temps de Fajr."])
  assert.deepStrictEqual(text({ kind: "time", entry: sunrise, minutes: 0 }, ar),
    ["الشروق · 08:21", "انتهى وقت الفجر."])
  assert.deepStrictEqual(text({ kind: "reminder", entry: sunrise, minutes: 1 }, en),
    ["Sunrise in 1 minute", "The sun rises at 08:21."])
  assert.deepStrictEqual(text({ kind: "reminder", entry: sunrise, minutes: 2 }, ar),
    ["الشروق بعد دقيقتين", "تشرق الشمس الساعة 08:21."])
  assert.notStrictEqual(Model.notificationText(onTime, en).glyph, Model.notificationText({ kind: "time", entry: sunrise }, en).glyph)

  const many = Array.from({ length: 100 }, (_, i) => "s" + i)
  assert.strictEqual(Model.parseFired(Model.serializeFired(many)).length, 40)
  assert.deepStrictEqual(Model.parseFired("not json"), [])
  report("notifications: on time, reminder, no duplicates and no burst after suspend; texts in English, French, Arabic")

  // ---- a partial catalog falls back to English, key by key
  const partial = lookup("tr", { catalogs: { en: readCatalog("en"), tr: { "prayer.asr": "İkindi" } } })
  assert.strictEqual(Model.barText(afternoon, countdownOnly, partial), "İkindi in 37 min")
  assert.strictEqual(Model.tooltipText(afternoon, partial), "İkindi at 14:37, in 37 minutes")
  assert.strictEqual(Model.panelHeader(null, partial).title, "Prayer times")
  report("fallback: a key missing from a catalog reads in English")

  // ---- numbers are written the language's way, as Omarchy's clock writes them
  // Persian, in Omarchy's registry: "٫" as decimal separator and Persian
  // digits. No Persian catalog yet, so the words are English.
  const fa = lookup("fa")
  assert.strictEqual(Model.barText(morning, cfg, fa), "Sunrise ۰۸:۲۱ · ۲۱ min")
  assert.strictEqual(Model.barText(dawn, cfg, fa), "Fajr ۰۷:۰۵ · ۱h۱۰")
  assert.strictEqual(Model.tooltipText(afternoon, fa), "Asr at ۱۴:۳۷, in ۳۷ minutes")
  assert.strictEqual(Model.methodLabel(config({ method: "egypt" }), fa), "Egyptian General Authority of Survey (۱۹٫۵° / ۱۷٫۵°)")
  assert.strictEqual(Model.locationText(unnamed, fa), "۴۸٫۸۵۷, ۲٫۳۵۲")
  assert.strictEqual(Model.notificationText(reminder, fa).headline, "Asr in ۹ minutes")
  report("numbers: the language's digits and decimal separator")
}
