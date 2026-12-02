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
  const start = Model.defaults()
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
  // A path the view does not change is refused, not written.
  const stranger = Model.applySetting(start, "location.latitude", 48.85)
  assert.strictEqual(stranger.problem.path, "location.latitude")
  assert.strictEqual(stranger.config.location.latitude, null)
  report("Asr school and high-latitude rule: applied; an unknown value or setting refused")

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
  // Every method, then Custom; two Asr schools; three high-latitude rules.
  const field = (config, path) => Model.calculationFields(config).find((f) => f.path === path)
  assert.deepStrictEqual(field(start, "method").options,
    ["france12", "mwl", "isna", "egypt", "karachi", "ummalqura", "kuwait", "qatar", "dubai", "turkey", "custom"])
  assert.deepStrictEqual(field(start, "asr").options, ["shafi", "hanafi"])
  assert.deepStrictEqual(field(start, "highLatitudeRule").options, ["middleOfTheNight", "seventhOfTheNight", "twilightAngle"])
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
  report("fields: method, custom angles for Custom alone, Isha's angle or minutes, Asr, high latitudes, offsets; "
    + "every method listed; values from the file, hand edits included")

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
  assert.strictEqual(stepped(Model.applySetting(start, "method", "turkey").config, "method", 1), "custom")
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
  // it (an option's name, or a number written the language's way) and its
  // unit; the sections' titles.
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
    ["Maghrib", "3", "min"], ["Icha", "-2", "min"]])
  assert.deepStrictEqual(shown(edited, ar), [
    ["الطريقة", "مخصصة", ""], ["زاوية الفجر", "17.5", "°"], ["العشاء", "الزاوية", ""],
    ["زاوية العشاء", "16", "°"], ["العصر", "الحنفي", ""], ["خطوط العرض العليا", "زاوية الشفق", ""],
    ["الفجر", "0", "د"], ["الشروق", "0", "د"], ["الظهر", "0", "د"], ["العصر", "0", "د"],
    ["المغرب", "3", "د"], ["العشاء", "-2", "د"]])
  assert.deepStrictEqual(shown(edited, lookup("fa"))[1].slice(1), ["۱۷٫۵", "°"], "Persian digits")
  const choices = (config, path, tr) => {
    const f = field(config, path)
    return f.options.map((option) => Model.optionLabel(f, option, tr))
  }
  assert.deepStrictEqual(choices(start, "asr", en), ["Standard", "Hanafi"])
  assert.deepStrictEqual(choices(start, "highLatitudeRule", fr), ["Milieu de la nuit", "Septième de la nuit", "Angle du crépuscule"])
  assert.deepStrictEqual(choices(custom, "custom.isha", ar), ["الزاوية", "دقائق"])
  assert.deepStrictEqual(choices(start, "method", en).slice(0, 2), ["Muslims of France", "Muslim World League"])
  // Every option of every field reads in English, French and Arabic.
  for (const tr of [en, fr, ar])
    for (const config of [start, custom, byMinutes.config])
      for (const f of Model.calculationFields(config)) {
        assert.doesNotMatch(Model.fieldLabel(f, tr), /^(settings|prayer)\./, `${tr.language} ${f.path}`)
        for (const option of f.options || [])
          assert.doesNotMatch(Model.optionLabel(f, option, tr), /^(settings|method)\./, `${tr.language} ${f.path} ${option}`)
      }
  assert.deepStrictEqual(["calculation", "offsets"].map((s) => Model.sectionTitle(s, en)), ["Calculation", "Adjustments"])
  assert.deepStrictEqual(["calculation", "offsets"].map((s) => Model.sectionTitle(s, fr)), ["Calcul", "Ajustements"])
  assert.deepStrictEqual(["calculation", "offsets"].map((s) => Model.sectionTitle(s, ar)), ["الحساب", "تعديل المواقيت"])
  report("texts: labels, values and units, options, sections; English, French, Arabic, Persian digits")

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
}
