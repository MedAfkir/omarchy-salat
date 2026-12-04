// Jumu'a, through Model (lib/Model.js): on Fridays Dhuhr is named Jumu'a in
// every text that names it, and a fixed Jumu'a time, when the settings give
// one, replaces Friday's Dhuhr and nothing else. test/run.js pins the
// Europe/Paris time zone before loading this file.
//
// In Paris, with the Muslims of France's method, the engine gives:
//   Thursday 3 December 2026  Dhuhr 12:40  Asr 14:37
//   Friday 4 December 2026    Dhuhr 12:41  Asr 14:36
//   Saturday 5 December 2026  Dhuhr 12:41  Asr 14:36

const assert = require("assert")
const { load } = require("./qmljs")
const { lookup } = require("./translations")

const Model = load("lib/Model.js")

const en = lookup("en")
const fr = lookup("fr")
const ar = lookup("ar")

const PARIS = { name: "Paris", latitude: 48.8566, longitude: 2.3522 }

// Muslims of France: the default before the method suggestion
// (test/suggestion.test.js), which the times above were worked out with.
function config(overrides) {
  return Model.normalize(Object.assign(Model.defaults(), { location: PARIS, method: "france12" }, overrides || {}))
}

function dayAt(settings, d, h, min) {
  return Model.buildDay(new Date(2026, 11, d, h, min), settings, Model.effectiveLocation(settings, null))
}

module.exports = function run(report) {
  // ---- Friday's Dhuhr reads Jumu'a; Thursday's and Saturday's read Dhuhr
  const cfg = config()
  const thursday = dayAt(cfg, 3, 11, 0)
  const friday = dayAt(cfg, 4, 11, 0)
  const saturday = dayAt(cfg, 5, 11, 0)
  assert.strictEqual(Model.barText(thursday, cfg, en), "Dhuhr 12:40 · 1h40")
  assert.strictEqual(Model.barText(friday, cfg, en), "Jumu'a 12:41 · 1h41")
  assert.strictEqual(Model.barText(friday, cfg, fr), "Joumou'a 12:41 · 1h41")
  assert.strictEqual(Model.barText(friday, cfg, ar), "الجمعة 12:41 · 1 س 41 د")
  assert.strictEqual(Model.barText(saturday, cfg, en), "Dhuhr 12:41 · 1h41")
  assert.strictEqual(Model.commandToday(thursday, en),
    "Fajr 07:09  Sunrise 08:25  Dhuhr 12:40  Asr 14:37  Maghrib 16:55  Isha 18:12")
  assert.strictEqual(Model.commandToday(friday, en),
    "Fajr 07:10  Sunrise 08:26  Jumu'a 12:41  Asr 14:36  Maghrib 16:55  Isha 18:11")
  report("Friday: Dhuhr reads Jumu'a in the bar and the day's times; Thursday and Saturday read Dhuhr")

  // ---- every text that names Friday's Dhuhr: the tooltip, the vertical bar,
  // the panel's header, the command line; while it has just begun, and as
  // the prayer after Fajr when Sunrise does not count
  assert.strictEqual(Model.tooltipText(friday, en), "Jumu'a at 12:41, in 1 h 41 min")
  assert.deepStrictEqual(Model.barLines(friday, en), ["Jum", "1h41"])
  assert.deepStrictEqual(Model.barLines(friday, fr), ["Jou", "1h41"])
  assert.strictEqual(Model.panelHeader(friday, en).title, "Jumu'a")
  assert.strictEqual(Model.commandNext(friday, en), "Jumu'a 12:41 (in 1 h 41 min)")
  const begun = dayAt(cfg, 4, 12, 45)
  assert.strictEqual(Model.barText(begun, cfg, en), "Jumu'a · now")
  assert.strictEqual(Model.panelHeader(begun, en).title, "Time for Jumu'a")
  assert.strictEqual(Model.panelHeader(begun, ar).title, "حان وقت الجمعة")
  const noSunrise = config({ includeSunrise: false })
  const afterFajr = dayAt(noSunrise, 4, 7, 15)
  assert.strictEqual(Model.panelHeader(afterFajr, en).following, "Next: Jumu'a at 12:41")
  assert.strictEqual(Model.panelHeader(afterFajr, fr).following, "Ensuite : Joumou'a à 12:41")
  // In the names' style the settings choose: Arabic, transliterated.
  const styled = (tr, prayerNames) => Model.reader(tr, config({ prayerNames, timeFormat: "24h" }))
  assert.strictEqual(Model.barText(friday, cfg, styled(fr, "arabic")), "الجمعة 12:41 · 1h41")
  assert.strictEqual(Model.barText(friday, cfg, styled(ar, "transliteration")), "Jumu'a 12:41 · 1 س 41 د")
  assert.deepStrictEqual(Model.barLines(friday, styled(fr, "transliteration")), ["Jum", "1h41"])
  assert.strictEqual(Model.barText(friday, cfg, styled(lookup("tr"), "local")), "Cuma 12:41 · 1h41")
  // The panel's list: Jumu'a, the Arabic name beside it.
  const listed = friday.rows.find((row) => row.key === "dhuhr")
  assert.strictEqual(Model.label(listed.name, en), "Jumu'a")
  assert.strictEqual(Model.arabicName(listed.name, en), "الجمعة")
  report("Friday: Jumu'a in the tooltip, the vertical bar, the panel's header and list, the command line, "
    + "begun and as the prayer after Fajr; local, Arabic and transliterated names")

  // ---- the notifications name Jumu'a: its announcement and its reminder,
  // and the reminder's preview in the settings view. Dhuhr's own setting
  // decides whether it notifies.
  const reminding = config({ notifications: { enabled: true, reminderMinutes: 10 } })
  const fridayDhuhr = friday.rows.find((row) => row.key === "dhuhr").date.getTime()
  const due = (settings, ms) => Model.dueAlerts(dayAt(settings, 4, 11, 0).schedule, ms, settings, [], 90).alerts
  const text = (alert, tr) => {
    const t = Model.notificationText(alert, tr)
    return [t.headline, t.body]
  }
  const announced = due(cfg, fridayDhuhr + 30000)
  assert.deepStrictEqual(announced.map((a) => a.entry.key), ["dhuhr"])
  assert.deepStrictEqual(text(announced[0], en), ["Jumu'a · 12:41", "It's time to pray."])
  assert.deepStrictEqual(text(announced[0], fr), ["Joumou'a · 12:41", "C'est l'heure de la prière."])
  assert.deepStrictEqual(text(announced[0], ar), ["الجمعة · 12:41", "حان وقت الصلاة."])
  const reminder = due(reminding, fridayDhuhr - 9 * 60000)
  assert.deepStrictEqual(text(reminder[0], en), ["Jumu'a in 9 minutes", "Jumu'a begins at 12:41."])
  assert.deepStrictEqual(text(reminder[0], fr), ["Joumou'a dans 9 minutes", "Joumou'a commence à 12:41."])
  const thursdayDhuhr = thursday.rows.find((row) => row.key === "dhuhr").date.getTime()
  const thursdayAlert = Model.dueAlerts(thursday.schedule, thursdayDhuhr + 30000, cfg, [], 90).alerts[0]
  assert.deepStrictEqual(text(thursdayAlert, en), ["Dhuhr · 12:40", "It's time to pray."])
  const noDhuhr = config({ notifications: { enabled: true, reminderMinutes: 0, prayers: { dhuhr: false } } })
  assert.deepStrictEqual(due(noDhuhr, fridayDhuhr + 30000), [], "Dhuhr off: no Jumu'a either")
  assert.strictEqual(Model.reminderPreview(friday, reminding, en), "Jumu'a: reminder at 12:31, prayer at 12:41")
  // The test notification, on a Friday morning: Jumu'a's announcement.
  assert.strictEqual(Model.notificationText(Model.testAlert(dayAt(noSunrise, 4, 9, 0), new Date()), en).headline,
    "Jumu'a · 12:41")
  report("notifications: Jumu'a announced and reminded on Fridays, Dhuhr on Thursdays, Dhuhr's setting deciding; "
    + "the reminder's preview and the test notification")

  // ---- a fixed Jumu'a time, in the settings file: off to start with, at
  // 13:30 once turned on; a time the file gets wrong reads 13:30.
  assert.deepStrictEqual(Model.defaults().jumua, { fixed: false, time: "13:30" })
  assert.deepStrictEqual(Model.parseConfig('{"jumua": {"fixed": true, "time": "13:15"}}').jumua, { fixed: true, time: "13:15" })
  assert.deepStrictEqual(Model.parseConfig('{"jumua": {"fixed": true, "time": "9:05"}}').jumua, { fixed: true, time: "09:05" })
  for (const time of ["25:00", "13:60", "noon", 1330, null])
    assert.strictEqual(Model.parseConfig(JSON.stringify({ jumua: { fixed: true, time } })).jumua.time, "13:30", String(time))
  assert.strictEqual(Model.parseConfig('{"jumua": {"fixed": "yes"}}').jumua.fixed, false)

  // It replaces Friday's Dhuhr for the display, the countdown and the
  // notification; Friday's other times, Thursday's and Saturday's stay the
  // engine's, and Dhuhr's shift does not move it.
  const fixed = config({ jumua: { fixed: true, time: "13:15" }, offsets: { dhuhr: 5 } })
  const times = (day) => day.rows.map((row) => Model.formatTime(row.date, en))
  assert.deepStrictEqual(times(dayAt(fixed, 4, 11, 0)), ["07:10", "08:26", "13:15", "14:36", "16:55", "18:11"])
  // Thursday's and Saturday's Dhuhr, 12:40 and 12:41, shifted by 5 minutes.
  assert.deepStrictEqual(times(dayAt(fixed, 3, 11, 0)), ["07:09", "08:25", "12:45", "14:37", "16:55", "18:12"], "Thursday")
  assert.deepStrictEqual(times(dayAt(fixed, 5, 11, 0)), ["07:11", "08:27", "12:46", "14:36", "16:55", "18:11"], "Saturday")
  const fixedFriday = dayAt(fixed, 4, 11, 0)
  assert.strictEqual(Model.barText(fixedFriday, fixed, en), "Jumu'a 13:15 · 2h15")
  assert.strictEqual(Model.commandToday(fixedFriday, en),
    "Fajr 07:10  Sunrise 08:26  Jumu'a 13:15  Asr 14:36  Maghrib 16:55  Isha 18:11")
  // At 12:50, past the engine's Dhuhr, Jumu'a is still to come.
  assert.strictEqual(Model.barText(dayAt(fixed, 4, 12, 50), fixed, en), "Jumu'a 13:15 · 25 min")
  // Once Fajr has begun, Sunrise not counting, the header's next prayer is
  // Jumu'a at its fixed time.
  const fixedNoSunrise = config({ jumua: { fixed: true, time: "13:15" }, includeSunrise: false })
  assert.strictEqual(Model.panelHeader(dayAt(fixedNoSunrise, 4, 7, 15), en).following, "Next: Jumu'a at 13:15")
  const fixedAt = (ms, settings) => Model.dueAlerts(dayAt(settings, 4, 11, 0).schedule, ms, settings, [], 90).alerts
  const fixedMs = new Date(2026, 11, 4, 13, 15).getTime()
  assert.deepStrictEqual(fixedAt(fridayDhuhr + 30000, fixed), [], "nothing at the engine's Dhuhr")
  const fixedAlert = fixedAt(fixedMs + 30000, fixed)
  assert.deepStrictEqual(fixedAlert.map((a) => text(a, en)), [["Jumu'a · 13:15", "It's time to pray."]])
  const fixedReminding = config({ jumua: { fixed: true, time: "13:15" }, notifications: { enabled: true, reminderMinutes: 10 } })
  assert.deepStrictEqual(fixedAt(fixedMs - 9 * 60000, fixedReminding).map((a) => text(a, en)),
    [["Jumu'a in 9 minutes", "Jumu'a begins at 13:15."]])
  // Turned off, the time kept in the file does nothing.
  const kept = config({ jumua: { fixed: false, time: "13:15" } })
  assert.deepStrictEqual(times(dayAt(kept, 4, 11, 0)), ["07:10", "08:26", "12:41", "14:36", "16:55", "18:11"])
  report("fixed Jumu'a time: off by default, 13:30 to start; it replaces Friday's Dhuhr in the bar, the countdown, "
    + "the day's times and the notifications, and nothing else, Dhuhr's shift included")

  // ---- the settings view: a Jumu'a section after the time shifts and before
  // the display, with the fixed time's switch, and the time while it is on.
  const start = Model.defaults()
  const jumuaFields = (settings) => Model.settingsFields(settings)
    .filter((f) => f.section === "jumua").map((f) => [f.path, f.kind, f.value])
  assert.deepStrictEqual(jumuaFields(start), [["jumua.fixed", "switch", false]])
  const on = Model.cycleSetting(start, "jumua.fixed")
  assert.strictEqual(on.problem, null)
  assert.deepStrictEqual(jumuaFields(on.config), [["jumua.fixed", "switch", true], ["jumua.time", "time", "13:30"]])
  assert.strictEqual(Model.stepSetting(start, "jumua.fixed", 1).config.jumua.fixed, true, "a step toward on")
  for (const settings of [start, on.config]) {
    const paths = Model.settingsFields(settings).map((f) => f.path)
    const first = paths.indexOf("jumua.fixed")
    assert.strictEqual(paths[first - 1], "offsets.isha", "after the time shifts")
    assert.strictEqual(paths[first + jumuaFields(settings).length], "display", "before the display")
  }
  // Turned off, the switch alone; the time stays in the file for next time.
  const off = Model.cycleSetting(Model.applySetting(on.config, "jumua.time", "13:15").config, "jumua.fixed").config
  assert.deepStrictEqual(off.jumua, { fixed: false, time: "13:15" })
  assert.deepStrictEqual(jumuaFields(off), [["jumua.fixed", "switch", false]])
  report("settings view: a Jumu'a section between the time shifts and the display; the fixed time's switch, "
    + "the time while it is on, kept while it is off")

  // The time, typed as a clock shows it: 24-hour, or 12-hour with AM or PM or
  // the format locale's markers, in the language's digits.
  const en12 = Model.reader(en, config({ timeFormat: "12h" }))
  const ar12 = Model.reader(ar, config({ timeFormat: "auto" }))
  const tr12 = Model.reader(lookup("tr"), config({ timeFormat: "12h" }))
  const fa12 = Model.reader(lookup("fa"), config({ timeFormat: "12h" }))
  const typed = (text, tr) => {
    const result = Model.applySetting(on.config, "jumua.time", text, tr)
    return result.problem ? result.problem.path : result.config.jumua.time
  }
  for (const text of ["13:15", "13h15", " 13.15 ", "1315", "١٣:١٥", "۱۳:۱۵", "1:15 PM", "1:15 pm"])
    assert.strictEqual(typed(text), "13:15", text)
  assert.strictEqual(typed("13"), "13:00")
  assert.strictEqual(typed("12:30 PM", en12), "12:30")
  assert.strictEqual(typed("12:30 AM", en12), "00:30")
  assert.strictEqual(typed("١:١٥ م", ar12), "13:15")
  assert.strictEqual(typed("1:15 ÖS", tr12), "13:15")
  assert.strictEqual(typed("۱:۱۵ ب.ظ.", fa12), "13:15")
  for (const text of ["25:00", "13:60", "13:5", "noon", "", "1:15 XM", "0:30 PM", "13:15 PM", 1315])
    assert.strictEqual(typed(text, en12), "jumua.time", `"${text}" refused`)
  // h and l, − and +: five minutes earlier or later, within the day.
  const stepped = (time, direction) =>
    Model.stepSetting(Model.applySetting(on.config, "jumua.time", time).config, "jumua.time", direction).config.jumua.time
  assert.strictEqual(stepped("13:30", 1), "13:35")
  assert.strictEqual(stepped("13:30", -1), "13:25")
  assert.strictEqual(stepped("23:58", 1), "23:59")
  assert.strictEqual(stepped("00:03", -1), "00:00")
  assert.notStrictEqual(Model.cycleSetting(on.config, "jumua.time").problem, null, "typed, not cycled")
  report("the fixed time: typed in 24 or 12 hours, AM/PM or the locale's markers, the language's digits; "
    + "anything else refused; five-minute steps within the day")

  // Its texts: the labels, Dhuhr's name in the switch's; the time on the
  // clock the settings want, which reads back as typed; the section's title,
  // Jumu'a's name in the names' style; a refusal.
  const field = (path) => Model.settingsFields(on.config).find((f) => f.path === path)
  const shown = (tr) => ["jumua.fixed", "jumua.time"].map((path) =>
    [Model.fieldLabel(field(path), tr), Model.fieldText(field(path), tr), Model.fieldUnit(field(path), tr)])
  assert.deepStrictEqual(shown(en), [["Fixed time instead of Dhuhr", "", ""], ["Time on Fridays", "13:30", ""]])
  assert.deepStrictEqual(shown(fr), [["Heure fixe au lieu de Dhohr", "", ""], ["Heure le vendredi", "13:30", ""]])
  assert.deepStrictEqual(shown(ar), [["وقت ثابت بدلًا من الظهر", "", ""], ["الوقت يوم الجمعة", "13:30", ""]])
  assert.strictEqual(Model.fieldText(field("jumua.time"), en12), "1:30 PM")
  assert.strictEqual(Model.fieldText(field("jumua.time"), ar12), "1:30 م")
  assert.strictEqual(Model.fieldText(field("jumua.time"), lookup("fa")), "۱۳:۳۰")
  for (const tr of [en, en12, ar12, tr12, fa12])
    assert.strictEqual(typed(Model.fieldText(field("jumua.time"), tr), tr), "13:30", "shown, then typed back")
  assert.deepStrictEqual([en, fr, ar].map((tr) => Model.sectionTitle("jumua", tr)), ["Jumu'a", "Joumou'a", "الجمعة"])
  assert.strictEqual(Model.sectionTitle("jumua", Model.reader(fr, config({ prayerNames: "transliteration" }))), "Jumu'a")
  const why = (text, tr) => Model.problemText(Model.applySetting(on.config, "jumua.time", text, tr).problem, tr)
  assert.strictEqual(why("25:00", en), "Time on Fridays: enter a time such as 13:30.")
  assert.strictEqual(why("midi", fr), "Heure le vendredi : entrez une heure, par exemple 13:30.")
  assert.strictEqual(why("x", ar), "الوقت يوم الجمعة: أدخل وقتًا مثل 13:30.")
  assert.strictEqual(why("x", en12), "Time on Fridays: enter a time such as 1:30 PM.")
  report("the fixed time's texts: labels, the time on the clock the settings want, the section's title, "
    + "a refusal; English, French, Arabic")

  // The shifts table, on a Friday with a fixed Jumu'a: Dhuhr's row shows
  // Dhuhr as its shift moves it (12:41 and 5 minutes), not Jumu'a's time.
  const fixedShifted = config({ jumua: { fixed: true, time: "13:15" }, offsets: { dhuhr: 5 } })
  const dhuhrShift = Model.settingsFields(fixedShifted).find((f) => f.path === "offsets.dhuhr")
  assert.strictEqual(Model.shiftedTime(dayAt(fixedShifted, 4, 11, 0), dhuhrShift, en), "12:46")
  assert.strictEqual(Model.shiftedTime(dayAt(fixedShifted, 3, 11, 0), dhuhrShift, en), "12:45", "Thursday")
  report("the shifts table on a Friday with a fixed Jumu'a: Dhuhr as its shift moves it")
}
