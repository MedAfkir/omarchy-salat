// Translation catalogs (i18n/<code>.json), checked for structure: what a
// contributor adding a language needs to know is wrong with their file.
//
//   - English is the source: every key the code reads is in it, and it has
//     no key the code never reads.
//   - Another catalog only has keys English has, with the same placeholders
//     (%1, %2 …), and plural entries where English has them, in the plural
//     categories of its language. It may lack keys: those read in English.
//   - The catalogs shipped complete (English, French, Arabic) have every key.
//   - Every catalog has every prayer name, long and short, Jumu'a included,
//     and the twelve Hijri months, and no two prayers or months share a
//     name: the catalogs of languages spoken by large Muslim communities ship
//     with these names alone.

const assert = require("assert")
const fs = require("fs")
const path = require("path")
const { readCatalog, catalogCodes, pluralCategories } = require("./translations")

const ROOT = path.join(__dirname, "..")
const COMPLETE = ["en", "fr", "ar"]
const PRAYER_NAMES_ONLY = ["tr", "id", "ms", "ur", "fa", "bn", "uz", "sw", "ru", "de"]
const PRAYERS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha", "jumua"]
const PRAYER_KEYS = PRAYERS.map((p) => `prayer.${p}`).concat(PRAYERS.map((p) => `prayer.${p}.short`))
const MONTH_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => `hijri.month.${m}`)
const CATEGORIES = ["zero", "one", "two", "few", "many", "other"]
// Keys the code builds from a prayer or method key, a Hijri month's number, a
// section of the settings view, one of a setting's options or a state of the
// city search, rather than writes whole.
const BUILT_KEYS = new RegExp("^(prayer\\.[a-z]+(\\.short)?|method\\.[a-z0-9]+|hijri\\.month\\.[0-9]+|settings\\.section\\.[a-z]+"
  + "|settings\\.(location\\.source|location\\.status|asr|highLatitudeRule|shafaq|custom\\.isha|display|prayerNames|timeFormat)"
  + "\\.[a-zA-Z0-9]+)$")

// The placeholders of a string, as Omarchy counts them: %1-style tokens.
function placeholders(text) {
  return (String(text).match(/%\d/g) || []).sort().join(" ")
}

function isPlural(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

// What is wrong with a catalog, compared with English. Plural rules are only
// known for the languages the tests know (test/translations.js).
function catalogProblems(english, catalog, code) {
  const problems = []
  for (const key of Object.keys(catalog)) {
    const value = catalog[key]
    if (!(key in english)) {
      problems.push(`${key}: not in English`)
      continue
    }
    const source = english[key]
    if (isPlural(source)) {
      if (!isPlural(value)) {
        problems.push(`${key}: not plural forms`)
        continue
      }
      const forms = Object.keys(value)
      if (forms.some((f) => !CATEGORIES.includes(f))) problems.push(`${key}: unknown plural category`)
      else if (forms.some((f) => typeof value[f] !== "string" || value[f].length === 0)) problems.push(`${key}: empty plural form`)
      else if (COMPLETE.includes(code) && forms.slice().sort().join() !== pluralCategories(code).slice().sort().join())
        problems.push(`${key}: plural categories differ from ${pluralCategories(code).join(", ")}`)
      // "other" carries every placeholder; no form invents one (a dual may
      // drop the count: "دقيقتين").
      const expected = placeholders(source.other)
      const allowed = expected.split(" ")
      if (placeholders(value.other || "") !== expected
        || forms.some((f) => placeholders(value[f]).split(" ").some((p) => p && !allowed.includes(p))))
        problems.push(`${key}: placeholders differ from English`)
    } else if (typeof value !== "string" || value.length === 0) {
      problems.push(`${key}: not a string`)
    } else if (placeholders(value) !== placeholders(source)) {
      problems.push(`${key}: placeholders differ from English`)
    }
  }
  return problems
}

// Keys written whole in the code: t("…") and tn("…") calls ("prayer." + key
// is a built key, not one written whole).
function keysInCode() {
  const files = ["lib/Model.js"].concat(fs.readdirSync(ROOT).filter((f) => f.endsWith(".qml")))
  const keys = new Set()
  for (const file of files) {
    const source = fs.readFileSync(path.join(ROOT, file), "utf8")
    for (const match of source.matchAll(/\btn?\("([A-Za-z][\w.]*\w)"\s*[,)]/g)) keys.add(match[1])
  }
  return keys
}

module.exports = function run(report) {
  const english = readCatalog("en")
  const codes = catalogCodes()

  // ---- the check itself catches what it should
  const sample = { "a.b": "%1 at %2", "c.d": { one: "%1 file", other: "%1 files" } }
  assert.deepStrictEqual(catalogProblems(sample, { "a.b": "%2 à %1" }, "fr"), [])
  assert.deepStrictEqual(catalogProblems(sample, { "x.y": "?" }, "fr"), ["x.y: not in English"])
  assert.deepStrictEqual(catalogProblems(sample, { "a.b": "%1 à" }, "fr"), ["a.b: placeholders differ from English"])
  assert.deepStrictEqual(catalogProblems(sample, { "a.b": "%1 à %3" }, "fr"), ["a.b: placeholders differ from English"])
  assert.deepStrictEqual(catalogProblems(sample, { "c.d": "%1 fichiers" }, "xx"), ["c.d: not plural forms"])
  assert.deepStrictEqual(catalogProblems(sample, { "c.d": { one: "%1 fichier", other: "fichiers" } }, "xx"),
    ["c.d: placeholders differ from English"])
  assert.deepStrictEqual(catalogProblems(sample, { "c.d": { one: "%1 fichier", other: "%1 fichiers" } }, "fr"),
    ["c.d: plural categories differ from one, many, other"])
  report("check: a key English lacks, different placeholders, malformed plurals")

  // ---- English, the source
  assert.ok(codes.includes("en"), "an English catalog")
  for (const key of Object.keys(english)) {
    const value = english[key]
    if (isPlural(value)) {
      assert.deepStrictEqual(Object.keys(value).sort(), ["one", "other"], `${key}: English plural forms`)
    } else {
      assert.ok(typeof value === "string" && value.length > 0, `${key}: English text`)
    }
  }
  const used = keysInCode()
  const missing = [...used].filter((key) => !(key in english))
  assert.deepStrictEqual(missing, [], "every key the code reads is in English")
  const unused = Object.keys(english).filter((key) => !used.has(key) && !BUILT_KEYS.test(key))
  assert.deepStrictEqual(unused, [], "English has no key the code never reads")
  report(`English: ${Object.keys(english).length} keys, every one read by the code`)

  // ---- every other catalog
  for (const code of codes.filter((c) => c !== "en")) {
    const catalog = readCatalog(code)
    assert.deepStrictEqual(catalogProblems(english, catalog, code), [], `i18n/${code}.json`)
    if (COMPLETE.includes(code)) {
      const absent = Object.keys(english).filter((key) => !(key in catalog))
      assert.deepStrictEqual(absent, [], `i18n/${code}.json is complete`)
    }
  }
  for (const code of COMPLETE) assert.ok(codes.includes(code), `i18n/${code}.json ships`)
  report(`catalogs: ${codes.join(", ")}; keys and placeholders match English, ${COMPLETE.join(", ")} complete`)

  // ---- prayer names
  assert.deepStrictEqual(Object.keys(english).filter((key) => key.startsWith("prayer.")).sort(), PRAYER_KEYS.slice().sort(),
    "English names every prayer, long and short, and nothing else under prayer.")
  for (const code of codes) {
    const catalog = readCatalog(code)
    assert.deepStrictEqual(PRAYER_KEYS.filter((key) => !(key in catalog)), [], `i18n/${code}.json names every prayer`)
    for (const suffix of ["", ".short"]) {
      const names = PRAYERS.map((p) => catalog[`prayer.${p}${suffix}`])
      assert.strictEqual(new Set(names).size, names.length, `i18n/${code}.json: two prayers share a name (${names.join(", ")})`)
    }
  }
  for (const code of PRAYER_NAMES_ONLY) assert.ok(codes.includes(code), `i18n/${code}.json ships`)
  report(`prayer names: every catalog names every prayer, long and short, Jumu'a included; ${PRAYER_NAMES_ONLY.join(", ")} ship`)

  // ---- Hijri months
  assert.deepStrictEqual(Object.keys(english).filter((key) => key.startsWith("hijri.month.")), MONTH_KEYS,
    "English names the twelve months, in order, and nothing else under hijri.month.")
  for (const code of codes) {
    const catalog = readCatalog(code)
    assert.deepStrictEqual(MONTH_KEYS.filter((key) => !(key in catalog)), [], `i18n/${code}.json names every month`)
    const names = MONTH_KEYS.map((key) => catalog[key])
    assert.strictEqual(new Set(names).size, names.length, `i18n/${code}.json: two months share a name (${names.join(", ")})`)
  }
  report("Hijri months: every catalog names the twelve, no two alike")
}
