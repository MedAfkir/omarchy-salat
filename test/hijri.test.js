// The Hijri date, through Model (lib/Model.js): the Umm al-Qura calendar of
// Saudi Arabia over its published range, the tabular Islamic calendar outside
// it, the adjustment of -2 to +2 days, the month names and the panel's line.
// test/run.js pins the Europe/Paris time zone before loading this file.
//
// The official dates below are those Saudi Arabia announced: the starts of
// Ramadan and Shawwal (Eid al-Fitr), the day of Eid al-Adha (10 Dhu
// al-Hijjah) and the Islamic new year, from 1445 to 1448.

const assert = require("assert")
const { load } = require("./qmljs")
const { lookup } = require("./translations")

const Model = load("lib/Model.js")

const en = lookup("en")
const fr = lookup("fr")
const ar = lookup("ar")

// The times below were worked out with the Muslims of France's method, the
// default before the method suggestion (test/suggestion.test.js).
function config(overrides) {
  return Model.normalize(Object.assign(Model.defaults(), { method: "france12" }, overrides || {}))
}

// The Hijri date at an instant of a civil day, noon unless said, as
// "1447-9-1" (year, month, day).
function hijri(y, m, d, settings, h = 12, min = 0) {
  const date = Model.hijriDate(new Date(y, m - 1, d, h, min), settings || config())
  return `${date.year}-${date.month}-${date.day}`
}

module.exports = function run(report) {
  // ---- official Umm al-Qura dates: the start of Ramadan, its last day and
  // Eid al-Fitr, a 30-day Ramadan (1445, 1447) and a 29-day one (1446);
  // Eid al-Adha; the new year, across the year's boundary
  const official = [
    [2024, 3, 11, "1445-9-1"], [2024, 4, 9, "1445-9-30"], [2024, 4, 10, "1445-10-1"],
    [2025, 3, 1, "1446-9-1"], [2025, 3, 29, "1446-9-29"], [2025, 3, 30, "1446-10-1"],
    [2025, 5, 28, "1446-12-1"], [2025, 6, 6, "1446-12-10"],
    [2025, 6, 25, "1446-12-29"], [2025, 6, 26, "1447-1-1"],
    [2026, 2, 17, "1447-8-29"], [2026, 2, 18, "1447-9-1"], [2026, 3, 19, "1447-9-30"], [2026, 3, 20, "1447-10-1"],
    [2026, 6, 16, "1448-1-1"]
  ]
  for (const [y, m, d, expected] of official) assert.strictEqual(hijri(y, m, d), expected, `${y}-${m}-${d}`)
  // The civil day decides, from its first minute to its last.
  assert.strictEqual(hijri(2026, 2, 17, config(), 23, 59), "1447-8-29")
  assert.strictEqual(hijri(2026, 2, 18, config(), 0, 0), "1447-9-1")
  report("official Umm al-Qura dates: Ramadan 1445 to 1447, its last day, Eid al-Fitr, Eid al-Adha, the new year")

  // ---- every day from 1420 to 1450 AH (April 1999 to May 2029), against
  // the Umm al-Qura calendar of ICU, which node ships: an independent copy of
  // the official table over that range (beyond 1450 its months drift from the
  // official ones, by a day in one month out of three)
  const icu = calendarOf("islamic-umalqura")
  let days = 0
  for (let date = new Date(1999, 3, 17, 12); date < new Date(2029, 4, 14, 12); date.setDate(date.getDate() + 1), days++)
    assert.strictEqual(hijri(date.getFullYear(), date.getMonth() + 1, date.getDate()), icu(date), date.toDateString())
  assert.strictEqual(hijri(1999, 4, 17), "1420-1-1")
  assert.strictEqual(hijri(2029, 5, 13), "1450-12-29")
  report(`Umm al-Qura, 1420 to 1450 AH: ${days} days, each the date ICU gives`)

  // ---- outside the table, the tabular Islamic calendar: every day of the
  // quarter century before it and after it, against ICU's (islamic-civil);
  // the table's first and last days; the first day of the calendar
  const civil = calendarOf("islamic-civil")
  const outside = [[new Date(1900, 0, 1, 12), new Date(1924, 7, 1, 12)], [new Date(2077, 10, 17, 12), new Date(2101, 0, 1, 12)]]
  days = 0
  for (const [from, to] of outside)
    for (let date = from; date < to; date.setDate(date.getDate() + 1), days++)
      assert.strictEqual(hijri(date.getFullYear(), date.getMonth() + 1, date.getDate()), civil(date), date.toDateString())
  assert.strictEqual(hijri(1924, 8, 1), "1343-1-1", "the table's first day")
  assert.strictEqual(hijri(2077, 11, 16), "1500-12-30", "the table's last day")
  assert.strictEqual(hijri(2077, 11, 17), "1501-1-1", "the next day, tabular")
  assert.strictEqual(hijri(622, 7, 19), "1-1-1", "1 Muharram 1 AH, 16 July 622 in the Julian calendar")
  report(`outside the table, the tabular calendar: ${days} days from 1900 to 1924 and from 2077 to 2100, `
    + "each the date ICU gives; the table's first and last days")

  // ---- the adjustment, for a community whose months start a day or two
  // before or after Umm al-Qura's: none to start with; whole days from -2
  // to +2 in the settings file, a value out of range brought within them,
  // anything else none
  assert.strictEqual(Model.defaults().hijriAdjustment, 0)
  const adjustment = (value) => Model.parseConfig(JSON.stringify({ hijriAdjustment: value })).hijriAdjustment
  assert.deepStrictEqual([-2, -1, 0, 1, 2].map(adjustment), [-2, -1, 0, 1, 2])
  assert.deepStrictEqual([5, -9, 1.4, "1", "x", null].map(adjustment), [2, -2, 1, 1, 0, 0])
  assert.strictEqual(adjustment(undefined), 0, "absent")
  // The date moves by as many days: on Umm al-Qura's 1 Ramadan 1447, a
  // community a day behind is still in Sha'ban; one a day ahead, at the eve
  // of its own Ramadan, is in it already.
  const adjusted = (n, y, m, d) => hijri(y, m, d, config({ hijriAdjustment: n }))
  assert.deepStrictEqual([-2, -1, 0, 1, 2].map((n) => adjusted(n, 2026, 2, 18)),
    ["1447-8-28", "1447-8-29", "1447-9-1", "1447-9-2", "1447-9-3"])
  assert.strictEqual(adjusted(1, 2026, 2, 17), "1447-9-1")
  assert.strictEqual(adjusted(-1, 2026, 3, 20), "1447-9-30", "Eid al-Fitr a day later")
  // Across the table's ends, into the tabular calendar and back.
  assert.strictEqual(adjusted(1, 2077, 11, 16), "1501-1-1")
  assert.strictEqual(adjusted(-2, 2077, 11, 18), "1500-12-30")
  assert.strictEqual(adjusted(1, 1924, 7, 31), "1343-1-1")
  report("the adjustment: none by default, whole days from -2 to +2, out of range brought within them; "
    + "the date moves by as many days, across a month's start and the table's ends")

  // ---- the panel's line: the day, the month's name in the interface
  // language, the year, in the language's digits. 3 December 2026 is 23
  // Jumada al-Akhirah 1448 by Umm al-Qura.
  const text = (tr, y, m, d, settings, h = 12, min = 0) =>
    Model.hijriText(new Date(y, m - 1, d, h, min), settings || config(), tr)
  assert.strictEqual(text(en, 2026, 12, 3), "23 Jumada al-Akhirah 1448 AH")
  assert.strictEqual(text(fr, 2026, 12, 3), "23 Joumada ath-thania 1448 H")
  assert.strictEqual(text(ar, 2026, 12, 3), "23 جمادى الآخرة 1448 هـ")
  assert.deepStrictEqual([en, fr, ar].map((tr) => text(tr, 2026, 2, 18)),
    ["1 Ramadan 1447 AH", "1 Ramadan 1447 H", "1 رمضان 1447 هـ"])
  // The languages that ship prayer names name the months too; the rest of
  // the line reads in English, as the rest of their interface.
  assert.strictEqual(text(lookup("tr"), 2026, 2, 18), "1 Ramazan 1447 AH")
  // (‌: Persian's zero-width non-joiner, inside a month's name)
  assert.strictEqual(text(lookup("fa"), 2026, 12, 3), "۲۳ جمادی‌الثانی ۱۴۴۸ AH")
  assert.strictEqual(text(lookup("ar", { zeroDigit: "٠" }), 2026, 12, 3), "٢٣ جمادى الآخرة ١٤٤٨ هـ")
  // The adjustment shows; the prayer names' style does not touch the months.
  assert.strictEqual(text(en, 2026, 12, 3, config({ hijriAdjustment: -1 })), "22 Jumada al-Akhirah 1448 AH")
  assert.strictEqual(text(Model.reader(fr, config({ prayerNames: "arabic" })), 2026, 2, 18), "1 Ramadan 1447 H")
  assert.strictEqual(text(Model.reader(ar, config({ prayerNames: "transliteration" })), 2026, 2, 18), "1 رمضان 1447 هـ")
  // It turns at midnight, with the civil day.
  assert.strictEqual(text(en, 2026, 2, 17, config(), 23, 59), "29 Sha'ban 1447 AH")
  assert.strictEqual(text(en, 2026, 2, 18, config(), 0, 0), "1 Ramadan 1447 AH")
  // Every month, in order.
  const months = (tr) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) =>
    text(tr, 2025, 6 + m, 1).replace(/^\S+ /, "").replace(/ \S+ \S+$/, ""))
  assert.deepStrictEqual(months(en), ["Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani", "Jumada al-Ula",
    "Jumada al-Akhirah", "Rajab", "Sha'ban", "Ramadan", "Shawwal", "Dhu al-Qi'dah", "Dhu al-Hijjah"])
  report("the panel's line: day, month and year, in English, French, Arabic, the prayer-name languages and their "
    + "digits; the adjustment; not the names' style; turning at midnight; the twelve months")

  // ---- the settings view: a section of its own, after the display and
  // before the notifications, with the adjustment as five chips, -2 to +2,
  // and under them, the date they give today
  const start = Model.defaults()
  const paths = (settings) => Model.settingsFields(settings).map((f) => f.path)
  const field = (settings) => Model.settingsFields(settings).find((f) => f.path === "hijriAdjustment")
  for (const settings of [start, config({ notifications: { enabled: false } })]) {
    const at = paths(settings).indexOf("hijriAdjustment")
    assert.strictEqual(paths(settings)[at - 1], "timeFormat", "after the display")
    assert.strictEqual(paths(settings)[at + 1], "notifications.enabled", "before the notifications")
  }
  const shown = field(start)
  assert.deepStrictEqual([shown.section, shown.kind, shown.value, shown.options], ["hijri", "choice", 0, [-2, -1, 0, 1, 2]])
  assert.strictEqual(shown.presets, true, "chips")
  // Its texts: the section's title, the chips' heading with its unit, the
  // chips, signed; the date under them.
  const texts = (tr, settings) => {
    const f = field(settings || start)
    return [Model.sectionTitle(f.section, tr), Model.fieldHeading(f, tr),
      f.options.map((option) => Model.optionLabel(f, option, tr)).join(" "), Model.fieldText(f, tr)]
  }
  assert.deepStrictEqual(texts(en), ["Hijri date", "Shift to match your country (days)", "-2 -1 0 +1 +2", "0"])
  assert.deepStrictEqual(texts(fr), ["Date hégirienne", "Décalage selon votre pays (jours)", "-2 -1 0 +1 +2", "0"])
  assert.deepStrictEqual(texts(ar), ["التاريخ الهجري", "تعديل ليوافق بلدك (أيام)", "-2 -1 0 +1 +2", "0"])
  assert.strictEqual(texts(lookup("fa"))[2], "-۲ -۱ ۰ +۱ +۲")
  assert.strictEqual(texts(en, config({ hijriAdjustment: 1 }))[3], "+1")
  const december3 = new Date(2026, 11, 3, 12)
  const note = (settings, tr, day) => Model.fieldNote(field(settings), december3, day || null, settings, tr)
  assert.strictEqual(note(start, en), "Today: 23 Jumada al-Akhirah 1448 AH", "without a location too")
  assert.strictEqual(note(config({ hijriAdjustment: 1 }), en), "Today: 24 Jumada al-Akhirah 1448 AH")
  assert.strictEqual(note(config({ hijriAdjustment: -2 }), fr), "Aujourd'hui : 21 Joumada ath-thania 1448 H")
  assert.strictEqual(note(start, ar), "اليوم: 23 جمادى الآخرة 1448 هـ")
  // The reminder's chips keep their note: at noon in Paris, Dhuhr at 12:40
  // and its reminder ten minutes before. A field without chips has none.
  const located = config({ location: { name: "Paris", latitude: 48.8566, longitude: 2.3522 },
    notifications: { enabled: true, reminderMinutes: 10 } })
  const day = Model.buildDay(december3, located, Model.effectiveLocation(located, null))
  const reminder = Model.settingsFields(located).find((f) => f.path === "notifications.reminderMinutes")
  assert.strictEqual(reminder.presets, true)
  assert.strictEqual(Model.fieldNote(reminder, december3, day, located, en), "Dhuhr: reminder at 12:30, prayer at 12:40")
  assert.strictEqual(Model.fieldNote(Model.settingsFields(start).find((f) => f.path === "method"), december3, day, start, en), "")
  report("settings view: a Hijri date section between the display and the notifications; the adjustment as chips, "
    + "-2 to +2, signed, and the date they give today; English, French, Arabic, Persian digits")

  // Chosen with the mouse or typed in the file's way, stepped with h and l
  // within -2 and +2, taken in turn with Enter; anything else refused.
  const set = (value, settings) => {
    const result = Model.applySetting(settings || start, "hijriAdjustment", value, en)
    return result.problem ? result.problem.path : result.config.hijriAdjustment
  }
  assert.deepStrictEqual([-2, -1, 1, 2, "1", "-2", "−1", "+1"].map((value) => set(value)), [-2, -1, 1, 2, 1, -2, -1, 1])
  for (const value of [3, -3, 0.5, "x", "", null])
    assert.strictEqual(set(value), "hijriAdjustment", `${value} refused`)
  assert.strictEqual(Model.problemText(Model.applySetting(start, "hijriAdjustment", 3, en).problem, en),
    "Shift to match your country: enter a whole number from -2 to 2.")
  const step = (from, direction) =>
    Model.stepSetting(config({ hijriAdjustment: from }), "hijriAdjustment", direction).config.hijriAdjustment
  assert.deepStrictEqual([[0, 1], [1, 1], [2, 1], [0, -1], [-2, -1]].map(([from, d]) => step(from, d)), [1, 2, 2, -1, -2])
  const cycled = (from) => Model.cycleSetting(config({ hijriAdjustment: from }), "hijriAdjustment").config.hijriAdjustment
  assert.deepStrictEqual([-2, 0, 2].map(cycled), [-1, 1, -2])
  assert.strictEqual(JSON.parse(Model.serializeConfig(config({ hijriAdjustment: -1 }))).hijriAdjustment, -1,
    "written to the file")
  report("the adjustment chosen, typed, stepped within -2 and +2 and taken in turn; anything else refused; "
    + "written to the file")
}

// The date of a civil day in one of ICU's calendars, as "1447-9-1".
function calendarOf(calendar) {
  const format = new Intl.DateTimeFormat("en-u-ca-" + calendar, { year: "numeric", month: "numeric", day: "numeric" })
  assert.strictEqual(format.resolvedOptions().calendar, calendar, `node's ICU has the ${calendar} calendar`)
  return (date) => {
    const parts = Object.fromEntries(format.formatToParts(date).map((p) => [p.type, p.value]))
    return `${parts.year}-${parts.month}-${parts.day}`
  }
}
