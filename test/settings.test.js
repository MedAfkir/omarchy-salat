// The settings view's rules, through Model (lib/Model.js): applying a change
// the user makes to the settings, refusing an invalid one with an
// explanation, and what the view lists. test/run.js pins the Europe/Paris
// time zone before loading this file.

const assert = require("assert")
const { load } = require("./qmljs")
const { lookup } = require("./translations")

const Model = load("lib/Model.js")

const en = lookup("en")
const fr = lookup("fr")
const ar = lookup("ar")

module.exports = function run(report) {
  // ---- a choice: the calculation method
  // The times below were worked out with the Muslims of France's method, the
  // default before the method suggestion (test/suggestion.test.js).
  const start = Model.normalize(Object.assign(Model.defaults(), { method: "france12" }))
  const mwl = Model.applySetting(start, "method", "mwl")
  assert.strictEqual(mwl.problem, null)
  assert.strictEqual(mwl.config.method, "mwl")
  assert.strictEqual(mwl.config.asr, "shafi", "the other settings are kept")
  assert.strictEqual(start.method, "france12", "the settings given are left as they were")
  const unknown = Model.applySetting(mwl.config, "method", "atlantis")
  assert.strictEqual(unknown.config.method, "mwl", "an unknown method is refused")
  assert.strictEqual(unknown.problem.path, "method")
  report("method: applied, the rest kept; an unknown one refused")

  // ---- the other choices: Asr school, high-latitude rule
  const hanafi = Model.applySetting(start, "asr", "hanafi")
  assert.strictEqual(hanafi.problem, null)
  assert.strictEqual(hanafi.config.asr, "hanafi")
  assert.strictEqual(Model.applySetting(start, "asr", "maliki").problem.path, "asr")
  for (const rule of ["seventhOfTheNight", "twilightAngle", "middleOfTheNight"]) {
    const ruled = Model.applySetting(hanafi.config, "highLatitudeRule", rule)
    assert.strictEqual(ruled.problem, null, rule)
    assert.strictEqual(ruled.config.highLatitudeRule, rule)
    assert.strictEqual(ruled.config.asr, "hanafi")
  }
  assert.strictEqual(Model.applySetting(start, "highLatitudeRule", "angleBased").config.highLatitudeRule, "middleOfTheNight")
  // The Moonsighting Committee's twilight: general, red or white.
  const moonsighting = Model.applySetting(start, "method", "moonsighting").config
  assert.strictEqual(moonsighting.shafaq, "general")
  for (const shafaq of ["ahmer", "abyad", "general"]) {
    const twilight = Model.applySetting(moonsighting, "shafaq", shafaq)
    assert.strictEqual(twilight.problem, null, shafaq)
    assert.strictEqual(twilight.config.shafaq, shafaq)
    assert.strictEqual(twilight.config.method, "moonsighting")
  }
  const blue = Model.applySetting(moonsighting, "shafaq", "azraq")
  assert.strictEqual(blue.problem.path, "shafaq")
  assert.strictEqual(blue.config.shafaq, "general")
  assert.strictEqual(Model.parseConfig('{"method": "moonsighting", "shafaq": "ahmer"}').shafaq, "ahmer", "from the file")
  assert.strictEqual(Model.parseConfig('{"method": "moonsighting", "shafaq": "red"}').shafaq, "general", "unknown in the file")
  // A path the view does not change is refused, not written.
  const stranger = Model.applySetting(start, "location.name", "Paris")
  assert.strictEqual(stranger.problem.path, "location.name")
  assert.strictEqual(stranger.config.location.name, "")
  report("Asr school, high-latitude rule, shafaq: applied; an unknown value or setting refused")

  // ---- custom angles, typed in a field: the Custom method takes them
  const custom = Model.applySetting(start, "method", "custom").config
  const fajr15 = Model.applySetting(custom, "custom.fajrAngle", "15.5")
  assert.strictEqual(fajr15.problem, null)
  assert.strictEqual(fajr15.config.custom.fajrAngle, 15.5)
  assert.strictEqual(Model.methodLabel(fajr15.config, en), "Custom (15.5° / 12°)")
  const isha13 = Model.applySetting(fajr15.config, "custom.ishaAngle", "13.5")
  assert.strictEqual(Model.methodLabel(isha13.config, en), "Custom (15.5° / 13.5°)")
  // Written the language's way: a decimal comma, Arabic-Indic or Persian
  // digits and separators, spaces around.
  for (const typed of ["15,5", "١٥٫٥", "۱۵٫۵", " 15.5 ", 15.5])
    assert.strictEqual(Model.applySetting(custom, "custom.fajrAngle", typed).config.custom.fajrAngle, 15.5, `"${typed}"`)
  // From 0° to 30°, both included.
  assert.strictEqual(Model.applySetting(custom, "custom.ishaAngle", "0").config.custom.ishaAngle, 0)
  assert.strictEqual(Model.applySetting(custom, "custom.ishaAngle", "30").config.custom.ishaAngle, 30)
  // Out of range or not a number: refused, the settings as they were.
  for (const typed of ["30.5", "-1", "", "  ", "abc", "1.2.3", "15°", "1e1", "Infinity", "--5", null]) {
    const refused = Model.applySetting(fajr15.config, "custom.fajrAngle", typed)
    assert.strictEqual(refused.problem && refused.problem.path, "custom.fajrAngle", `"${typed}" refused`)
    assert.strictEqual(refused.config.custom.fajrAngle, 15.5, `"${typed}" leaves the angle as it was`)
  }
  report("custom angles: applied to the Custom method, typed the language's way, from 0° to 30°; "
    + "anything else refused")

  // ---- Isha by its angle, or a fixed number of minutes after Maghrib:
  // 90 minutes to start with (Umm al-Qura's and Qatar's), then from 1 to 180
  // whole minutes; back to the angle, the angle kept meanwhile.
  const byMinutes = Model.applySetting(isha13.config, "custom.isha", "interval")
  assert.strictEqual(byMinutes.problem, null)
  assert.strictEqual(Model.methodLabel(byMinutes.config, en), "Custom (15.5° / 90 min)")
  const after75 = Model.applySetting(byMinutes.config, "custom.ishaInterval", "75")
  assert.strictEqual(after75.problem, null)
  assert.strictEqual(Model.methodLabel(after75.config, en), "Custom (15.5° / 75 min)")
  assert.strictEqual(Model.methodLabel(Model.applySetting(after75.config, "custom.isha", "interval").config, en),
    "Custom (15.5° / 75 min)", "already by minutes: the minutes kept")
  assert.strictEqual(Model.methodLabel(Model.applySetting(after75.config, "custom.ishaInterval", "180").config, en),
    "Custom (15.5° / 180 min)")
  assert.strictEqual(Model.methodLabel(Model.applySetting(after75.config, "custom.ishaInterval", "1").config, en),
    "Custom (15.5° / 1 min)")
  for (const typed of ["0", "181", "90.5", "-5", "soon"]) {
    const refused = Model.applySetting(after75.config, "custom.ishaInterval", typed)
    assert.strictEqual(refused.problem && refused.problem.path, "custom.ishaInterval", `"${typed}" refused`)
    assert.strictEqual(Model.methodLabel(refused.config, en), "Custom (15.5° / 75 min)", `"${typed}" changes nothing`)
  }
  const byAngle = Model.applySetting(after75.config, "custom.isha", "angle")
  assert.strictEqual(Model.methodLabel(byAngle.config, en), "Custom (15.5° / 13.5°)")
  assert.strictEqual(Model.applySetting(byAngle.config, "custom.isha", "moonset").problem.path, "custom.isha")
  report("Isha: by its angle or by 1 to 180 whole minutes after Maghrib, 90 to start with; the angle kept meanwhile")

  // ---- a shift per prayer, in whole minutes from -60 to 60: the day's
  // times move by it. 30 November 2026 in Paris, Muslims of France: Fajr
  // 07:05, Sunrise 08:21, Dhuhr 12:39, Asr 14:37, Maghrib 16:57, Isha 18:13.
  const PARIS = { name: "Paris", latitude: 48.8566, longitude: 2.3522 }
  const times = (config) => Model.buildDay(new Date(2026, 10, 30, 12, 0), config, PARIS).rows
    .map((row) => Model.formatTime(row.date, en))
  assert.deepStrictEqual(times(start), ["07:05", "08:21", "12:39", "14:37", "16:57", "18:13"])
  let shifted = start
  for (const [key, typed] of [["fajr", "-10"], ["sunrise", "−3"], ["dhuhr", "+5"], ["asr", "60"], ["maghrib", "-60"], ["isha", " 7 "]]) {
    const result = Model.applySetting(shifted, "offsets." + key, typed)
    assert.strictEqual(result.problem, null, `${key} ${typed}`)
    shifted = result.config
  }
  assert.deepStrictEqual(times(shifted), ["06:55", "08:18", "12:44", "15:37", "15:57", "18:20"])
  for (const typed of ["61", "-61", "2.5", "five", ""]) {
    const refused = Model.applySetting(shifted, "offsets.isha", typed)
    assert.strictEqual(refused.problem && refused.problem.path, "offsets.isha", `"${typed}" refused`)
    assert.deepStrictEqual(times(refused.config), times(shifted), `"${typed}" moves nothing`)
  }
  assert.strictEqual(Model.applySetting(start, "offsets.jumua", "5").problem.path, "offsets.jumua", "no such prayer")
  report("offsets: each prayer's time moves by whole minutes from -60 to 60, signs typed either way; anything else refused")

  // ---- what the settings view lists, in order, under its sections: the
  // custom angles only for the Custom method, Isha's angle or its minutes
  // as it is timed; each with its value as the settings stand.
  const OFFSETS = ["offsets.fajr", "offsets.sunrise", "offsets.dhuhr", "offsets.asr", "offsets.maghrib", "offsets.isha"]
  const listed = (config) => Model.calculationFields(config).map((f) => [f.section, f.path])
  const AFTER_METHOD = [["calculation", "asr"], ["calculation", "highLatitudeRule"]].concat(OFFSETS.map((p) => ["offsets", p]))
  assert.deepStrictEqual(listed(start), [["calculation", "method"]].concat(AFTER_METHOD))
  assert.deepStrictEqual(listed(custom), [["calculation", "method"], ["calculation", "custom.fajrAngle"],
    ["calculation", "custom.isha"], ["calculation", "custom.ishaAngle"]].concat(AFTER_METHOD))
  assert.deepStrictEqual(listed(byMinutes.config), [["calculation", "method"], ["calculation", "custom.fajrAngle"],
    ["calculation", "custom.isha"], ["calculation", "custom.ishaInterval"]].concat(AFTER_METHOD))
  // The Moonsighting Committee: its twilight, and no high-latitude rule, which
  // its seasonal rules replace.
  assert.deepStrictEqual(listed(moonsighting), [["calculation", "method"], ["calculation", "shafaq"],
    ["calculation", "asr"]].concat(OFFSETS.map((p) => ["offsets", p])))
  // Every method, then Custom; two Asr schools; three high-latitude rules;
  // three twilights for the Moonsighting Committee.
  const field = (config, path) => Model.calculationFields(config).find((f) => f.path === path)
  assert.deepStrictEqual(field(start, "method").options,
    ["france12", "mwl", "isna", "egypt", "karachi", "ummalqura", "gulf", "kuwait", "qatar", "dubai", "singapore",
      "malaysia", "indonesia", "turkey", "russia", "jordan", "portugal", "tunisia", "algeria", "morocco",
      "moonsighting", "tehran", "jafari", "custom"])
  assert.deepStrictEqual(field(start, "asr").options, ["shafi", "hanafi"])
  assert.deepStrictEqual(field(start, "highLatitudeRule").options, ["middleOfTheNight", "seventhOfTheNight", "twilightAngle"])
  assert.deepStrictEqual(field(moonsighting, "shafaq").options, ["general", "ahmer", "abyad"])
  assert.deepStrictEqual(field(custom, "custom.isha").options, ["angle", "interval"])
  // The values, from the settings file as it was last read: an edit by hand
  // shows in the view.
  const edited = Model.parseConfig(JSON.stringify({
    method: "custom", custom: { fajrAngle: 17.5, ishaAngle: 16, ishaInterval: 0 }, asr: "hanafi",
    highLatitudeRule: "twilightAngle", offsets: { maghrib: 3, isha: -2 }
  }))
  const values = (config) => Model.calculationFields(config).map((f) => f.value)
  assert.deepStrictEqual(values(edited), ["custom", 17.5, "angle", 16, "hanafi", "twilightAngle", 0, 0, 0, 0, 3, -2])
  assert.deepStrictEqual(values(after75.config).slice(0, 4), ["custom", 15.5, "interval", 75])
  assert.deepStrictEqual(values(start), ["france12", "shafi", "middleOfTheNight", 0, 0, 0, 0, 0, 0])
  // A number field, or a choice among its options.
  assert.deepStrictEqual(["custom.fajrAngle", "custom.isha", "custom.ishaAngle", "offsets.asr", "highLatitudeRule"]
    .map((path) => field(custom, path).kind), ["number", "choice", "number", "number", "choice"])
  report("fields: method, custom angles for Custom alone, Isha's angle or minutes, the Moonsighting Committee's "
    + "twilight in place of high latitudes, Asr, offsets; every method listed; values from the file, hand edits included")

  // ---- a step from the keyboard (h and l, the arrows): the next or the
  // previous option, staying at the ends; half a degree, or a minute,
  // staying within the bounds.
  const stepped = (config, path, direction) => {
    const result = Model.stepSetting(config, path, direction)
    assert.strictEqual(result.problem, null, `${path} ${direction}`)
    return field(result.config, path).value
  }
  assert.strictEqual(stepped(start, "method", 1), "mwl")
  assert.strictEqual(stepped(start, "method", -1), "france12", "the first method stays")
  assert.strictEqual(stepped(Model.applySetting(start, "method", "turkey").config, "method", 1), "russia")
  assert.strictEqual(stepped(Model.applySetting(start, "method", "jafari").config, "method", 1), "custom")
  assert.strictEqual(stepped(custom, "method", 1), "custom", "Custom, the last, stays")
  assert.strictEqual(stepped(start, "asr", 1), "hanafi")
  assert.strictEqual(stepped(start, "highLatitudeRule", 1), "seventhOfTheNight")
  assert.strictEqual(Model.methodLabel(Model.stepSetting(isha13.config, "custom.isha", 1).config, en), "Custom (15.5° / 90 min)")
  assert.strictEqual(stepped(fajr15.config, "custom.fajrAngle", 1), 16)
  assert.strictEqual(stepped(fajr15.config, "custom.fajrAngle", -1), 15)
  const dubaiLike = Model.applySetting(custom, "custom.ishaAngle", "18.2").config
  assert.strictEqual(stepped(dubaiLike, "custom.ishaAngle", 1), 18.7)
  assert.strictEqual(stepped(dubaiLike, "custom.ishaAngle", -1), 17.7)
  assert.strictEqual(stepped(Model.applySetting(custom, "custom.ishaAngle", "29.8").config, "custom.ishaAngle", 1), 30)
  assert.strictEqual(stepped(Model.applySetting(custom, "custom.fajrAngle", "0.2").config, "custom.fajrAngle", -1), 0)
  assert.strictEqual(stepped(after75.config, "custom.ishaInterval", 1), 76)
  assert.strictEqual(stepped(Model.applySetting(after75.config, "custom.ishaInterval", "1").config, "custom.ishaInterval", -1), 1)
  assert.strictEqual(stepped(start, "offsets.isha", -1), -1)
  assert.strictEqual(stepped(start, "offsets.isha", 1), 1)
  assert.strictEqual(stepped(Model.applySetting(start, "offsets.fajr", "60").config, "offsets.fajr", 1), 60)
  assert.strictEqual(stepped(Model.applySetting(start, "offsets.fajr", "-60").config, "offsets.fajr", -1), -60)
  report("steps: the next or previous option, staying at the ends; half a degree or a minute, within the bounds")

  // ---- Enter or Space on a choice: the next option, the first again after
  // the last; the other one of two.
  const cycled = (config, path) => {
    const result = Model.cycleSetting(config, path)
    assert.strictEqual(result.problem, null, path)
    return field(result.config, path).value
  }
  assert.strictEqual(cycled(start, "asr"), "hanafi")
  assert.strictEqual(cycled(hanafi.config, "asr"), "shafi")
  assert.strictEqual(cycled(custom, "custom.isha"), "interval")
  assert.strictEqual(cycled(byMinutes.config, "custom.isha"), "angle")
  assert.strictEqual(cycled(start, "method"), "mwl")
  assert.strictEqual(cycled(custom, "method"), "france12", "after Custom, the first method")
  assert.notStrictEqual(Model.cycleSetting(start, "offsets.isha").problem, null, "a number has no next option")
  report("Enter on a choice: the next option, the first again after the last")

  // ---- a key typed on a number field starts typing the number when a number
  // can begin with it, written the language's way.
  for (const key of ["5", "0", "-", "+", "−", ".", ",", "٥", "۵", "٫"])
    assert.ok(Model.startsNumber(key), `"${key}" starts a number`)
  for (const key of ["a", "s", "e", " ", "\t", "", "12", "°"])
    assert.ok(!Model.startsNumber(key), `"${key}" does not`)
  report("a number field: a digit, a sign or a decimal separator typed starts the number; any other key does not")

  // ---- the view's texts: each field's label, its value as the view shows
  // it (an option's name, or a number written the language's way, a shift
  // with its sign) and its unit; the sections' titles.
  const shown = (config, tr) => Model.calculationFields(config)
    .map((f) => [Model.fieldLabel(f, tr), Model.fieldText(f, tr), Model.fieldUnit(f, tr)])
  assert.deepStrictEqual(shown(after75.config, en), [
    ["Method", "Custom", ""], ["Fajr angle", "15.5", "°"], ["Isha", "Minutes", ""],
    ["Minutes after Maghrib", "75", "min"], ["Asr", "Standard", ""], ["High latitudes", "Middle of the night", ""],
    ["Fajr", "0", "min"], ["Sunrise", "0", "min"], ["Dhuhr", "0", "min"], ["Asr", "0", "min"],
    ["Maghrib", "0", "min"], ["Isha", "0", "min"]])
  assert.deepStrictEqual(shown(edited, fr), [
    ["Méthode", "Personnalisée", ""], ["Angle du Fajr", "17,5", "°"], ["Icha", "Angle", ""],
    ["Angle de l'Icha", "16", "°"], ["Asr", "Hanafite", ""], ["Hautes latitudes", "Angle du crépuscule", ""],
    ["Fajr", "0", "min"], ["Chourouq", "0", "min"], ["Dhohr", "0", "min"], ["Asr", "0", "min"],
    ["Maghrib", "+3", "min"], ["Icha", "-2", "min"]])
  assert.deepStrictEqual(shown(edited, ar), [
    ["الطريقة", "مخصصة", ""], ["زاوية الفجر", "17.5", "°"], ["العشاء", "الزاوية", ""],
    ["زاوية العشاء", "16", "°"], ["العصر", "الحنفي", ""], ["خطوط العرض العليا", "زاوية الشفق", ""],
    ["الفجر", "0", "د"], ["الشروق", "0", "د"], ["الظهر", "0", "د"], ["العصر", "0", "د"],
    ["المغرب", "+3", "د"], ["العشاء", "-2", "د"]])
  assert.deepStrictEqual(shown(edited, lookup("fa"))[1].slice(1), ["۱۷٫۵", "°"], "Persian digits")
  const choices = (config, path, tr) => {
    const f = field(config, path)
    return f.options.map((option) => Model.optionLabel(f, option, tr))
  }
  assert.deepStrictEqual(choices(start, "asr", en), ["Standard", "Hanafi"])
  assert.deepStrictEqual(choices(start, "highLatitudeRule", fr), ["Milieu de la nuit", "Septième de la nuit", "Angle du crépuscule"])
  assert.deepStrictEqual(choices(custom, "custom.isha", ar), ["الزاوية", "دقائق"])
  assert.deepStrictEqual(choices(start, "method", en).slice(0, 2), ["Muslims of France", "Muslim World League"])
  assert.deepStrictEqual(choices(moonsighting, "shafaq", en), ["General", "Red (ahmer)", "White (abyad)"])
  assert.deepStrictEqual(choices(moonsighting, "shafaq", fr), ["Général", "Rouge (ahmer)", "Blanc (abyad)"])
  assert.deepStrictEqual(choices(moonsighting, "shafaq", ar), ["عام", "الأحمر", "الأبيض"])
  assert.deepStrictEqual([en, fr, ar].map((tr) => Model.fieldLabel(field(moonsighting, "shafaq"), tr)),
    ["Isha twilight (shafaq)", "Crépuscule de l'Icha (chafaq)", "شفق العشاء"])
  // Every option of every field reads in English, French and Arabic.
  for (const tr of [en, fr, ar])
    for (const config of [start, custom, byMinutes.config, moonsighting])
      for (const f of Model.calculationFields(config)) {
        assert.doesNotMatch(Model.fieldLabel(f, tr), /^(settings|prayer)\./, `${tr.language} ${f.path}`)
        for (const option of f.options || [])
          assert.doesNotMatch(Model.optionLabel(f, option, tr), /^(settings|method)\./, `${tr.language} ${f.path} ${option}`)
      }
  assert.deepStrictEqual(["calculation", "offsets"].map((s) => Model.sectionTitle(s, en)), ["Calculation", "Prayers"])
  assert.deepStrictEqual(["calculation", "offsets"].map((s) => Model.sectionTitle(s, fr)), ["Calcul", "Prières"])
  assert.deepStrictEqual(["calculation", "offsets"].map((s) => Model.sectionTitle(s, ar)), ["الحساب", "الصلوات"])
  report("texts: labels, values and units, options, sections; English, French, Arabic, Persian digits")

  // ---- the table of time shifts: a row per time, Sunrise included, with
  // its time as shifted, so that a shift shows where it is set, and the
  // shift with its sign; over it, a line on what it is for and the columns'
  // headings. 30 November 2026 in Paris, as above.
  const table = (config, tr, location) => {
    const day = location === null ? null : Model.buildDay(new Date(2026, 10, 30, 12, 0), config, PARIS)
    return Model.calculationFields(config).filter((f) => f.section === "offsets")
      .map((f) => [Model.fieldLabel(f, tr), Model.shiftedTime(day, f, tr), Model.fieldText(f, tr)])
  }
  assert.deepStrictEqual(table(start, en), [["Fajr", "07:05", "0"], ["Sunrise", "08:21", "0"], ["Dhuhr", "12:39", "0"],
    ["Asr", "14:37", "0"], ["Maghrib", "16:57", "0"], ["Isha", "18:13", "0"]])
  assert.deepStrictEqual(table(shifted, fr), [["Fajr", "06:55", "-10"], ["Chourouq", "08:18", "-3"], ["Dhohr", "12:44", "+5"],
    ["Asr", "15:37", "+60"], ["Maghrib", "15:57", "-60"], ["Icha", "18:20", "+7"]])
  // − / + and h / l step a minute, and the time follows at once.
  assert.deepStrictEqual(table(Model.stepSetting(start, "offsets.isha", 1).config, en)[5], ["Isha", "18:14", "+1"])
  assert.deepStrictEqual(table(Model.stepSetting(start, "offsets.fajr", -1).config, ar)[0], ["الفجر", "07:04", "-1"])
  const twelve = { ...start, timeFormat: "12h" }
  assert.deepStrictEqual(table(twelve, Model.reader(en, twelve))[3], ["Asr", "2:37 PM", "0"], "the clock the settings want")
  assert.deepStrictEqual(table(shifted, lookup("fa"))[2].slice(2), ["+۵"], "Persian digits")
  assert.deepStrictEqual(table(start, en, null)[0], ["Fajr", "--:--", "0"], "no location, no time")
  assert.deepStrictEqual(Model.shiftsTable(en), { hint: "Each time, and its shift to match your mosque.",
    time: "Time", shift: "Shift (min)" })
  assert.deepStrictEqual(Model.shiftsTable(fr), { hint: "Chaque horaire, et son décalage pour suivre votre mosquée.",
    time: "Heure", shift: "Décalage (min)" })
  assert.deepStrictEqual(Model.shiftsTable(ar), { hint: "كل وقت، وتعديله ليوافق مسجدك.", time: "الوقت", shift: "تعديل (د)" })
  report("the time shifts: a row per time with its shifted time and its signed shift, following a step at once; "
    + "the hint and the columns; English, French, Arabic")

  // ---- a refusal explained: what the field takes
  const why = (config, path, typed, tr) => Model.problemText(Model.applySetting(config, path, typed).problem, tr)
  assert.strictEqual(why(custom, "custom.fajrAngle", "45", en), "Fajr angle: enter a number from 0 to 30.")
  assert.strictEqual(why(custom, "custom.fajrAngle", "abc", fr), "Angle du Fajr : entrez un nombre de 0 à 30.")
  assert.strictEqual(why(custom, "custom.ishaAngle", "-3", ar), "زاوية العشاء: أدخل رقمًا من 0 إلى 30.")
  assert.strictEqual(why(start, "offsets.isha", "2.5", en), "Isha: enter a whole number from -60 to 60.")
  assert.strictEqual(why(start, "offsets.isha", "90", fr), "Icha : entrez un nombre entier de -60 à 60.")
  assert.strictEqual(why(start, "offsets.isha", "x", ar), "العشاء: أدخل عددًا صحيحًا من -60 إلى 60.")
  assert.strictEqual(why(byMinutes.config, "custom.ishaInterval", "0", en), "Minutes after Maghrib: enter a whole number from 1 to 180.")
  assert.strictEqual(why(start, "method", "atlantis", en), "Method: choose one of the options.")
  assert.strictEqual(why(start, "method", "atlantis", fr), "Méthode : choisissez l'une des options.")
  assert.strictEqual(why(start, "offsets.isha", "x", lookup("fa")), "عشا: enter a whole number from -۶۰ to ۶۰.")
  assert.strictEqual(Model.problemText(null, en), "", "nothing refused, nothing to say")
  report("refusals: what the field takes, in English, French and Arabic")

  // ---- display: what the bar shows, the prayer names' style and the clock,
  // seen in the bar. 30 November 2026 in Paris at 14:00, Asr at 14:37.
  const located = { ...start, location: PARIS, timeFormat: "24h" }
  const bar = (config, hour, minute) => {
    const day = Model.buildDay(new Date(2026, 10, 30, hour, minute), config, Model.effectiveLocation(config, null))
    return Model.barText(day, config, Model.reader(en, config))
  }
  assert.strictEqual(bar(located, 14, 0), "Asr 14:37 · 37 min")
  const shows = (path, value) => {
    const result = Model.applySetting(located, path, value)
    assert.strictEqual(result.problem, null, `${path} ${value}`)
    return bar(result.config, 14, 0)
  }
  assert.strictEqual(shows("display", "time"), "Asr 14:37")
  assert.strictEqual(shows("display", "countdown"), "Asr in 37 min")
  assert.strictEqual(shows("display", "both"), "Asr 14:37 · 37 min")
  assert.strictEqual(shows("prayerNames", "arabic"), "العصر 14:37 · 37 min")
  assert.strictEqual(shows("prayerNames", "transliteration"), "Asr 14:37 · 37 min")
  assert.strictEqual(shows("timeFormat", "12h"), "Asr 2:37 PM · 37 min")
  assert.strictEqual(shows("timeFormat", "auto"), "Asr 2:37 PM · 37 min", "English's clock, en-US")
  for (const [path, value] of [["display", "icon"], ["prayerNames", "latin"], ["timeFormat", "13h"], ["display", true]]) {
    const refused = Model.applySetting(located, path, value)
    assert.strictEqual(refused.problem && refused.problem.path, path, `${path} ${value} refused`)
    assert.strictEqual(bar(refused.config, 14, 0), "Asr 14:37 · 37 min", `${path} ${value} changes nothing`)
  }
  report("display: the bar's format, the prayer names' style and the clock, applied and seen in the bar; "
    + "anything else refused")

  // ---- Sunrise as the next time, a switch: at 07:30 Fajr has begun (07:05)
  // and the sun rises at 08:21.
  assert.strictEqual(bar(located, 7, 30), "Sunrise 08:21 · 51 min")
  const noSunrise = Model.applySetting(located, "includeSunrise", false)
  assert.strictEqual(noSunrise.problem, null)
  assert.strictEqual(bar(noSunrise.config, 7, 30), "Dhuhr 12:39 · 5h09")
  assert.strictEqual(bar(Model.applySetting(noSunrise.config, "includeSunrise", true).config, 7, 30), "Sunrise 08:21 · 51 min")
  for (const value of ["false", 0, 1, null, "on"]) {
    const refused = Model.applySetting(noSunrise.config, "includeSunrise", value)
    assert.strictEqual(refused.problem && refused.problem.path, "includeSunrise", `${value} refused`)
    assert.strictEqual(bar(refused.config, 7, 30), "Dhuhr 12:39 · 5h09", `${value} changes nothing`)
  }
  // Enter or Space turns it over; a step toward the end edge, where the
  // switch's knob stands when on, turns it on, toward the start edge off.
  const sunriseAfter = (result) => {
    assert.strictEqual(result.problem, null)
    return result.config.includeSunrise
  }
  assert.strictEqual(sunriseAfter(Model.cycleSetting(located, "includeSunrise")), false)
  assert.strictEqual(sunriseAfter(Model.cycleSetting(noSunrise.config, "includeSunrise")), true)
  assert.strictEqual(sunriseAfter(Model.stepSetting(noSunrise.config, "includeSunrise", 1)), true)
  assert.strictEqual(sunriseAfter(Model.stepSetting(located, "includeSunrise", 1)), true, "on stays on")
  assert.strictEqual(sunriseAfter(Model.stepSetting(located, "includeSunrise", -1)), false)
  assert.strictEqual(sunriseAfter(Model.stepSetting(noSunrise.config, "includeSunrise", -1)), false, "off stays off")
  report("Sunrise as the next time: a switch, on or off, turned over by Enter, on and off by a step; anything else refused")

  // ---- how long a prayer that has begun stays in the bar: whole minutes
  // from 0 (never) to 60, 10 by default.
  const begun = (typed, hour, minute) => {
    const result = Model.applySetting(located, "nowMinutes", typed)
    assert.strictEqual(result.problem, null, `"${typed}"`)
    return bar(result.config, hour, minute)
  }
  assert.strictEqual(bar(located, 7, 6), "Fajr · now", "10 minutes by default")
  assert.strictEqual(bar(located, 7, 15), "Sunrise 08:21 · 1h06")
  assert.strictEqual(begun("30", 7, 30), "Fajr · now")
  assert.strictEqual(begun("26", 7, 30), "Fajr · now")
  assert.strictEqual(begun("25", 7, 30), "Sunrise 08:21 · 51 min")
  assert.strictEqual(begun("60", 8, 4), "Fajr · now")
  assert.strictEqual(begun("0", 7, 6), "Sunrise 08:21 · 1h15", "0: never")
  for (const typed of ["61", "-1", "2.5", "soon", ""]) {
    const refused = Model.applySetting(located, "nowMinutes", typed)
    assert.strictEqual(refused.problem && refused.problem.path, "nowMinutes", `"${typed}" refused`)
    assert.strictEqual(bar(refused.config, 7, 6), "Fajr · now", `"${typed}" changes nothing`)
  }
  const nowAfter = (config, direction) => Model.stepSetting(config, "nowMinutes", direction).config.nowMinutes
  assert.strictEqual(nowAfter(located, 1), 11)
  assert.strictEqual(nowAfter(located, -1), 9)
  assert.strictEqual(nowAfter(Model.applySetting(located, "nowMinutes", "60").config, 1), 60)
  assert.strictEqual(nowAfter(Model.applySetting(located, "nowMinutes", "0").config, -1), 0)
  report("a prayer that has begun: shown in the bar for 0 to 60 whole minutes, 10 by default; anything else refused")

  // ---- notifications: on or off, which prayers notify, Sunrise off by
  // default, and a reminder from 0 (none) to 120 whole minutes before. Seen
  // in what the service sends some seconds after a time of the day, or
  // before it.
  const due = (config, key, seconds) => {
    const entry = Model.buildDay(new Date(2026, 10, 30, 12, 0), config, PARIS).rows.find((row) => row.key === key)
    const nowMs = entry.date.getTime() + seconds * 1000
    const day = Model.buildDay(new Date(nowMs), config, PARIS)
    return Model.dueAlerts(day.schedule, nowMs, config, [], 90).alerts
      .map((alert) => [alert.kind, alert.entry.key].concat(alert.kind === "reminder" ? [alert.minutes] : []).join(" "))
  }
  const notifying = (config, path, value) => {
    const result = Model.applySetting(config, path, value)
    assert.strictEqual(result.problem, null, `${path} ${value}`)
    return result.config
  }
  assert.deepStrictEqual(due(located, "asr", 10), ["time asr"])
  assert.deepStrictEqual(due(located, "asr", -600), [], "no reminder by default")
  assert.deepStrictEqual(due(located, "sunrise", 10), [], "Sunrise does not notify by default")
  const silent = notifying(located, "notifications.enabled", false)
  assert.deepStrictEqual(due(silent, "asr", 10), [])
  assert.deepStrictEqual(due(notifying(silent, "notifications.enabled", true), "asr", 10), ["time asr"])
  assert.deepStrictEqual(due(notifying(located, "notifications.prayers.asr", false), "asr", 10), [])
  assert.deepStrictEqual(due(notifying(located, "notifications.prayers.asr", false), "maghrib", 10), ["time maghrib"])
  assert.deepStrictEqual(due(notifying(located, "notifications.prayers.sunrise", true), "sunrise", 10), ["time sunrise"])
  for (const key of ["fajr", "dhuhr", "maghrib", "isha"])
    assert.deepStrictEqual(due(notifying(located, `notifications.prayers.${key}`, false), key, 10), [], key)
  const reminded = notifying(located, "notifications.reminderMinutes", "15")
  assert.deepStrictEqual(due(reminded, "asr", -600), ["reminder asr 10"])
  assert.deepStrictEqual(due(notifying(located, "notifications.reminderMinutes", "5"), "asr", -600), [])
  assert.deepStrictEqual(due(notifying(located, "notifications.reminderMinutes", "120"), "fajr", -7140), ["reminder fajr 119"])
  assert.deepStrictEqual(due(notifying(reminded, "notifications.reminderMinutes", "0"), "asr", -600), [], "0: no reminder")
  for (const [path, value] of [["notifications.reminderMinutes", "121"], ["notifications.reminderMinutes", "-1"],
    ["notifications.reminderMinutes", "7.5"], ["notifications.reminderMinutes", "soon"], ["notifications.enabled", "yes"],
    ["notifications.prayers.asr", 0], ["notifications.prayers.jumua", true], ["notifications.prayers", true]]) {
    const refused = Model.applySetting(reminded, path, value)
    assert.strictEqual(refused.problem && refused.problem.path, path, `${path} ${value} refused`)
    assert.deepStrictEqual(due(refused.config, "asr", -600), ["reminder asr 10"], `${path} ${value} changes nothing`)
  }
  assert.strictEqual(Model.cycleSetting(located, "notifications.enabled").config.notifications.enabled, false)
  assert.strictEqual(Model.cycleSetting(located, "notifications.prayers.sunrise").config.notifications.prayers.sunrise, true)
  assert.strictEqual(Model.stepSetting(located, "notifications.prayers.fajr", -1).config.notifications.prayers.fajr, false)
  report("notifications: on or off, each prayer on or off, Sunrise off by default, a reminder 0 to 120 whole minutes "
    + "before; anything else refused")

  // ---- the reminder in the view: none, 5, 10, 15 or 30 minutes, and one set
  // by hand in the file among them, in order. A step goes to the next or the
  // previous, staying at the ends; Enter or Space to the next, none again
  // after the last.
  const presets = (config) => Model.settingsFields(config).find((f) => f.path === "notifications.reminderMinutes").options
  const byHand = { ...located, notifications: { ...located.notifications, reminderMinutes: 20 } }
  assert.deepStrictEqual(presets(located), [0, 5, 10, 15, 30])
  assert.deepStrictEqual(presets(byHand), [0, 5, 10, 15, 20, 30])
  assert.deepStrictEqual(presets(notifying(located, "notifications.reminderMinutes", "120")), [0, 5, 10, 15, 30, 120])
  const reminderAfter = (config, direction) => {
    const result = Model.stepSetting(config, "notifications.reminderMinutes", direction)
    assert.strictEqual(result.problem, null)
    return result.config.notifications.reminderMinutes
  }
  assert.strictEqual(reminderAfter(located, 1), 5)
  assert.strictEqual(reminderAfter(located, -1), 0, "none stays none")
  assert.strictEqual(reminderAfter(reminded, 1), 30)
  assert.strictEqual(reminderAfter(reminded, -1), 10)
  assert.strictEqual(reminderAfter(byHand, 1), 30)
  assert.strictEqual(reminderAfter(byHand, -1), 15)
  assert.strictEqual(reminderAfter(notifying(located, "notifications.reminderMinutes", "30"), 1), 30, "30 stays 30")
  assert.strictEqual(reminderAfter(notifying(located, "notifications.reminderMinutes", "120"), 1), 120)
  const cycledReminder = (config) => Model.cycleSetting(config, "notifications.reminderMinutes").config
    .notifications.reminderMinutes
  assert.strictEqual(cycledReminder(located), 5)
  assert.strictEqual(cycledReminder(byHand), 30)
  assert.strictEqual(cycledReminder(notifying(located, "notifications.reminderMinutes", "30")), 0)
  // Once left, a reminder set by hand is offered no more.
  assert.deepStrictEqual(presets(Model.stepSetting(byHand, "notifications.reminderMinutes", 1).config), [0, 5, 10, 15, 30])
  // A preset chosen comes as its chip's value, a string; like the one set by
  // hand, it takes effect in the next notifications.
  assert.deepStrictEqual(due(notifying(located, "notifications.reminderMinutes", "30"), "asr", -600), ["reminder asr 10"])
  assert.deepStrictEqual(due(byHand, "asr", -1200), ["reminder asr 20"])
  assert.deepStrictEqual(due(byHand, "asr", -1500), [])
  report("the reminder: none, 5, 10, 15 or 30 minutes, one set by hand among them; steps staying at the ends, "
    + "Enter to the next")

  // ---- the line under the reminder: when it comes for the next time that
  // notifies, and when that time comes; without a reminder, that a single
  // notification comes, at the time. Paris: Asr 14:37, Maghrib 16:57, and
  // Fajr 07:07 on 1 December.
  const preview = (config, tr, hour, minute) => {
    const day = Model.buildDay(new Date(2026, 10, 30, hour, minute), config, PARIS)
    return Model.reminderPreview(day, config, Model.reader(tr, config))
  }
  assert.strictEqual(preview(reminded, en, 14, 0), "Asr: reminder at 14:22, prayer at 14:37")
  assert.strictEqual(preview(reminded, fr, 14, 0), "Asr : rappel à 14:22, prière à 14:37")
  assert.strictEqual(preview(reminded, ar, 14, 0), "العصر: تذكير الساعة 14:22، والصلاة الساعة 14:37")
  assert.strictEqual(preview(byHand, en, 14, 0), "Asr: reminder at 14:17, prayer at 14:37", "a reminder set by hand")
  assert.strictEqual(preview(reminded, en, 14, 30), "Asr: reminder at 14:22, prayer at 14:37", "its reminder already sent")
  assert.strictEqual(preview(notifying(reminded, "notifications.prayers.asr", false), en, 14, 0),
    "Maghrib: reminder at 16:42, prayer at 16:57", "Asr does not notify")
  assert.strictEqual(preview(reminded, en, 7, 30), "Dhuhr: reminder at 12:24, prayer at 12:39", "Sunrise does not notify")
  assert.strictEqual(preview(reminded, en, 20, 0), "Fajr: reminder at 06:52, prayer at 07:07", "after Isha, tomorrow's Fajr")
  assert.strictEqual(preview({ ...reminded, prayerNames: "arabic", timeFormat: "12h" }, fr, 14, 0),
    "العصر : rappel à 2:22 PM, prière à 2:37 PM", "the names and the clock as the settings want them")
  assert.strictEqual(preview(located, en, 14, 0), "No reminder: one notification, at the prayer's time.")
  assert.strictEqual(preview(located, fr, 14, 0), "Pas de rappel : une seule notification, à l'heure de la prière.")
  assert.strictEqual(preview(located, ar, 14, 0), "بلا تذكير: إشعار واحد عند وقت الصلاة.")
  assert.strictEqual(Model.reminderPreview(null, located, en), "No reminder: one notification, at the prayer's time.",
    "without a location too")
  // Nothing to say without a location, with no time that notifies, or with
  // notifications off.
  assert.strictEqual(Model.reminderPreview(null, reminded, en), "")
  let unnotified = reminded
  for (const key of Model.KEYS) unnotified = notifying(unnotified, `notifications.prayers.${key}`, false)
  assert.strictEqual(preview(unnotified, en, 14, 0), "")
  assert.strictEqual(preview(notifying(reminded, "notifications.enabled", false), en, 14, 0), "")
  assert.strictEqual(preview(silent, en, 14, 0), "")
  report("the reminder's preview: the next time that notifies, its reminder and its time; or a single notification; "
    + "English, French, Arabic")

  // ---- the whole view: the location (test/location.test.js), the
  // calculation settings, then Jumu'a's fixed time (test/jumua.test.js), then
  // the display, then the Hijri date's adjustment (test/hijri.test.js), then
  // the notifications: their switch, the times that notify (one field, a
  // chip per time) and the reminder; each with its value as the settings
  // stand, the defaults to start with. With notifications off, their switch
  // alone. No test button: omarchy-shell salat test sends one.
  const viewed = (config) => Model.settingsFields(config).map((f) => [f.section, f.path, f.kind, f.value])
  const calculation = (config) => {
    const fields = Model.settingsFields(config)
    const first = fields.findIndex((f) => f.section !== "location")
    return fields.slice(first, first + Model.calculationFields(config).length)
  }
  assert.strictEqual(Model.settingsFields(start)[0].section, "location", "the location first")
  assert.deepStrictEqual(calculation(start), Model.calculationFields(start))
  assert.deepStrictEqual(calculation(custom), Model.calculationFields(custom),
    "the calculation settings as they are listed for Custom too")
  // The fields from Jumu'a's on.
  const jumuaOn = (config) => Model.settingsFields(config).findIndex((f) => f.path === "jumua.fixed")
  const fromJumua = (config) => viewed(config).slice(jumuaOn(config))
  assert.deepStrictEqual(fromJumua(start), [
    ["jumua", "jumua.fixed", "switch", false],
    ["display", "display", "choice", "both"],
    ["display", "includeSunrise", "switch", true],
    ["display", "nowMinutes", "number", 10],
    ["display", "prayerNames", "choice", "local"],
    ["display", "timeFormat", "choice", "auto"],
    ["hijri", "hijriAdjustment", "choice", 0],
    ["notifications", "notifications.enabled", "switch", true],
    ["notifications", "notifications.prayers", "switches",
      { fajr: true, sunrise: false, dhuhr: true, asr: true, maghrib: true, isha: true }],
    ["notifications", "notifications.reminderMinutes", "choice", 0]])
  assert.deepStrictEqual(fromJumua(silent).slice(7), [["notifications", "notifications.enabled", "switch", false]],
    "notifications off: their switch alone")
  assert.deepStrictEqual(fromJumua(Model.cycleSetting(silent, "notifications.enabled").config).slice(7),
    fromJumua(located).slice(7), "on again: the rest back, as it was")
  const setting = (config, path) => Model.settingsFields(config).find((f) => f.path === path)
  assert.deepStrictEqual(setting(start, "display").options, ["both", "time", "countdown"])
  assert.deepStrictEqual(setting(start, "prayerNames").options, ["local", "arabic", "transliteration"])
  assert.deepStrictEqual(setting(start, "timeFormat").options, ["auto", "24h", "12h"])
  // The chips: the six times, each its own switch.
  assert.deepStrictEqual(setting(start, "notifications.prayers").options, ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"])
  const chipsAfter = (result) => {
    assert.strictEqual(result.problem, null)
    return setting(result.config, "notifications.prayers").value
  }
  assert.deepStrictEqual(chipsAfter(Model.cycleSetting(start, "notifications.prayers.sunrise")),
    { fajr: true, sunrise: true, dhuhr: true, asr: true, maghrib: true, isha: true })
  assert.deepStrictEqual(chipsAfter(Model.cycleSetting(start, "notifications.prayers.isha")),
    { fajr: true, sunrise: false, dhuhr: true, asr: true, maghrib: true, isha: false })
  // The field itself takes no value: its chips do. A step on it, which walks
  // its chips in the view, changes nothing.
  assert.strictEqual(Model.applySetting(start, "notifications.prayers", "asr").problem.path, "notifications.prayers")
  assert.notStrictEqual(Model.cycleSetting(start, "notifications.prayers").problem, null)
  const walked = Model.stepSetting(start, "notifications.prayers", 1)
  assert.strictEqual(walked.problem, null)
  assert.strictEqual(Model.serializeConfig(walked.config), Model.serializeConfig(start))
  // From the file as it was last read, hand edits included, out-of-range
  // minutes brought within the bounds.
  const handEdited = Model.parseConfig(JSON.stringify({
    display: "countdown", includeSunrise: false, nowMinutes: 90, prayerNames: "arabic", timeFormat: "12h",
    hijriAdjustment: -4, notifications: { enabled: true, reminderMinutes: 500, prayers: { fajr: false, sunrise: true } }
  }))
  assert.deepStrictEqual(fromJumua(handEdited).map((f) => f[3]),
    [false, "countdown", false, 60, "arabic", "12h", -2, true,
      { fajr: false, sunrise: true, dhuhr: true, asr: true, maghrib: true, isha: true }, 120])
  assert.strictEqual(setting(Model.parseConfig('{"nowMinutes": -5, "notifications": {"reminderMinutes": -5}}'),
    "nowMinutes").value, 0)
  assert.strictEqual(setting(Model.parseConfig('{"notifications": {"reminderMinutes": -5}}'),
    "notifications.reminderMinutes").value, 0)
  for (const config of [start, silent, handEdited])
    assert.ok(Model.settingsFields(config).every((f) => f.path !== "notifications.test"), "no test button")
  report("the whole view: location, calculation, Jumu'a, display, Hijri date, notifications; off, their switch alone; the times that notify as "
    + "one field of chips; no test button; defaults and hand edits, within the bounds")

  // ---- the display's and the notifications' texts: labels, values as the
  // view shows them (a switch and the chips show none: the knob and the
  // chips say it), units, options, sections, refusals.
  const shownAfter = (config, tr) => Model.settingsFields(config).slice(jumuaOn(config) + 1)
    .map((f) => [Model.fieldLabel(f, tr), Model.fieldText(f, tr), Model.fieldUnit(f, tr)])
  assert.deepStrictEqual(shownAfter(start, en), [
    ["Bar shows", "Time and countdown", ""], ["Count down to Sunrise", "", ""], ["“Now” in the bar", "10", "min"],
    ["Prayer names", "Interface language", ""], ["Time format", "Automatic", ""],
    ["Shift to match your country", "0", "days"],
    ["Send notifications", "", ""], ["Notify for", "", ""], ["Reminder before each prayer", "None", "min"]])
  assert.deepStrictEqual(shownAfter(handEdited, fr), [
    ["La barre affiche", "Le compte à rebours", ""], ["Compte à rebours jusqu'au Chourouq", "", ""],
    ["« Maintenant » dans la barre", "60", "min"], ["Noms des prières", "Arabe", ""], ["Format de l'heure", "12 heures", ""],
    ["Décalage selon votre pays", "-2", "jours"],
    ["Envoyer des notifications", "", ""], ["Prières notifiées", "", ""], ["Rappel avant chaque prière", "120", "min"]])
  assert.deepStrictEqual(shownAfter(handEdited, ar), [
    ["يعرض الشريط", "العد التنازلي", ""], ["العد التنازلي حتى الشروق", "", ""], ["«الآن» في الشريط", "60", "د"],
    ["أسماء الصلوات", "العربية", ""], ["تنسيق الوقت", "12 ساعة", ""],
    ["تعديل ليوافق بلدك", "-2", "أيام"],
    ["إرسال الإشعارات", "", ""], ["الصلوات المُنبَّه لها", "", ""], ["تذكير قبل كل صلاة", "120", "د"]])
  // A chip reads the time's name, in the style the settings choose.
  const chips = (config, tr) => setting(config, "notifications.prayers").options
    .map((key) => Model.optionLabel(setting(config, "notifications.prayers"), key, tr))
  assert.deepStrictEqual(chips(start, en), ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"])
  assert.deepStrictEqual(chips(start, fr), ["Fajr", "Chourouq", "Dhohr", "Asr", "Maghrib", "Icha"])
  assert.deepStrictEqual(chips(handEdited, Model.reader(fr, handEdited)),
    ["الفجر", "الشروق", "الظهر", "العصر", "المغرب", "العشاء"])
  // The prayer names in labels follow the style the settings choose.
  assert.strictEqual(Model.fieldLabel(setting(start, "includeSunrise"), Model.reader(fr, handEdited)),
    "Compte à rebours jusqu'au الشروق")
  const options = (path, tr) => {
    const f = setting(start, path)
    return f.options.map((option) => Model.optionLabel(f, option, tr))
  }
  assert.deepStrictEqual(options("display", en), ["Time and countdown", "Time", "Countdown"])
  assert.deepStrictEqual(options("prayerNames", fr), ["Langue de l'interface", "Arabe", "Translittération"])
  assert.deepStrictEqual(options("timeFormat", ar), ["تلقائي", "24 ساعة", "12 ساعة"])
  const reminders = (tr) => {
    const f = setting(byHand, "notifications.reminderMinutes")
    return f.options.map((option) => Model.optionLabel(f, option, tr))
  }
  assert.deepStrictEqual(reminders(en), ["None", "5", "10", "15", "20", "30"])
  assert.deepStrictEqual(reminders(fr), ["Aucun", "5", "10", "15", "20", "30"])
  assert.deepStrictEqual(reminders(ar), ["بدون", "5", "10", "15", "20", "30"])
  assert.deepStrictEqual(reminders(lookup("fa")).slice(1, 3), ["۵", "۱۰"], "Persian digits")
  assert.strictEqual(Model.fieldText(setting(byHand, "notifications.reminderMinutes"), en), "20")
  // Over its presets, the reminder's label with its unit.
  const heading = (tr) => Model.fieldHeading(setting(start, "notifications.reminderMinutes"), tr)
  assert.deepStrictEqual([en, fr, ar].map(heading),
    ["Reminder before each prayer (min)", "Rappel avant chaque prière (min)", "تذكير قبل كل صلاة (د)"])
  assert.strictEqual(Model.fieldHeading(setting(start, "notifications.prayers"), fr), "Prières notifiées", "no unit")
  for (const tr of [en, fr, ar])
    for (const f of Model.settingsFields(handEdited)) {
      assert.doesNotMatch(Model.fieldLabel(f, tr), /^(settings|prayer)\./, `${tr.language} ${f.path}`)
      for (const option of f.options || [])
        assert.doesNotMatch(Model.optionLabel(f, option, tr), /^(settings|method)\./, `${tr.language} ${f.path} ${option}`)
    }
  assert.deepStrictEqual(["display", "notifications"].map((s) => Model.sectionTitle(s, en)), ["Display", "Notifications"])
  assert.deepStrictEqual(["display", "notifications"].map((s) => Model.sectionTitle(s, fr)), ["Affichage", "Notifications"])
  assert.deepStrictEqual(["display", "notifications"].map((s) => Model.sectionTitle(s, ar)), ["العرض", "الإشعارات"])
  assert.strictEqual(why(start, "nowMinutes", "61", en), "“Now” in the bar: enter a whole number from 0 to 60.")
  assert.strictEqual(why(start, "notifications.reminderMinutes", "121", fr),
    "Rappel avant chaque prière : entrez un nombre entier de 0 à 120.")
  assert.strictEqual(why(start, "notifications.reminderMinutes", "-1", ar),
    "تذكير قبل كل صلاة: أدخل عددًا صحيحًا من 0 إلى 120.")
  assert.strictEqual(why(start, "includeSunrise", "yes", en), "Count down to Sunrise: choose one of the options.")
  report("display and notifications texts: labels, values, units, options, sections, refusals; English, French, Arabic")

  // ---- the test notification (omarchy-shell salat test): the next time of
  // the day as its announcement would read, said to be a test, in the
  // language and the prayer names' style.
  const testAt = (config, tr, hour, minute, location) => {
    const now = new Date(2026, 10, 30, hour, minute)
    const day = Model.buildDay(now, config, location === undefined ? PARIS : location)
    const message = Model.notificationText(Model.testAlert(day, now), Model.reader(tr, config))
    return [message.headline, message.body, message.glyph]
  }
  const moon = Model.notificationText({ kind: "time", entry: { key: "asr", date: new Date() } }, en).glyph
  const sun = Model.notificationText({ kind: "time", entry: { key: "sunrise", date: new Date() } }, en).glyph
  assert.deepStrictEqual(testAt(located, en, 14, 0), ["Asr · 14:37", "A test: this is how each prayer will be announced.", moon])
  assert.deepStrictEqual(testAt(located, fr, 14, 0), ["Asr · 14:37", "Un essai : chaque prière sera annoncée ainsi.", moon])
  assert.deepStrictEqual(testAt(located, ar, 14, 0), ["العصر · 14:37", "تجربة: هكذا سيُعلَن عن كل صلاة.", moon])
  assert.deepStrictEqual(testAt({ ...located, prayerNames: "arabic", timeFormat: "12h" }, fr, 14, 0).slice(0, 1),
    ["العصر · 2:37 PM"])
  assert.deepStrictEqual(testAt(located, fr, 7, 30), ["Chourouq · 08:21", "Un essai : chaque prière sera annoncée ainsi.", sun])
  assert.deepStrictEqual(testAt(noSunrise.config, en, 7, 30).slice(0, 1), ["Dhuhr · 12:39"])
  // Notifications off or the prayer not notified: the test still comes,
  // since it was asked for.
  assert.deepStrictEqual(testAt(silent, en, 14, 0).slice(0, 1), ["Asr · 14:37"])
  // Without a location, Asr at the moment it is asked for.
  assert.deepStrictEqual(testAt(located, en, 14, 0, null), ["Asr · 14:00", "A test: this is how each prayer will be announced.", moon])
  report("the test notification: the next time's announcement, said to be a test; the language and the names' style")
}
