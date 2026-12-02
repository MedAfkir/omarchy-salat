// A stand-in, under node, for what omarchy-shell hands Model's text
// functions (Language.qml): the plugin's catalogs (i18n/<code>.json) read the
// way Omarchy's Commons.Translations reads them, numbers written the way
// Commons.I18n.formatNumber writes them, and the Arabic catalog whatever the
// language.
//
//   lookup("fr")                        the French catalog over English
//   lookup("ar", { zeroDigit: "٠" })    the same, with other digits
//   lookup("xx", { catalogs: {...} })   catalogs given as data
//
// Fallback, as in Omarchy: the language, then its base language (pt-BR to
// pt), then English, then the key itself.

const fs = require("fs")
const path = require("path")
const { load } = require("./qmljs")

const I18N = path.join(__dirname, "..", "i18n")

// From Omarchy's language registry (default/i18n/locales.json).
const REGISTRY = {
  en: { formatLocale: "en-US", decimal: ".", zeroDigit: "0" },
  fr: { formatLocale: "fr-FR", decimal: ",", zeroDigit: "0" },
  ar: { formatLocale: "ar-AE", decimal: ".", zeroDigit: "0" },
  tr: { formatLocale: "tr-TR", decimal: ",", zeroDigit: "0" },
  fa: { formatLocale: "fa-IR", decimal: "٫", zeroDigit: "۰" }
}

// A format locale's clock as Qt gives it (Qt.locale(code)): its short time
// pattern, timeFormat(Locale.ShortFormat), and its AM/PM markers, amText and
// pmText; from CLDR, as Qt's locale data is.
const CLOCKS = {
  "en-US": { pattern: "h:mm AP", am: "AM", pm: "PM" },
  "fr-FR": { pattern: "HH:mm", am: "AM", pm: "PM" },
  "ar-AE": { pattern: "h:mm AP", am: "ص", pm: "م" },
  "tr-TR": { pattern: "HH:mm", am: "ÖÖ", pm: "ÖS" },
  "fa-IR": { pattern: "H:mm", am: "ق.ظ.", pm: "ب.ظ." }
}

// CLDR plural categories for whole counts, from Omarchy's
// shell/Commons/Plural.js, for the languages the tests use.
function within(value, low, high) {
  return value >= low && value <= high
}

function pluralCategory(code, count) {
  const n = Math.abs(Math.trunc(Number(count) || 0))
  const n100 = n % 100
  const millions = n !== 0 && n % 1000000 === 0
  switch (code) {
    case "fr":
      return n <= 1 ? "one" : millions ? "many" : "other"
    case "ar":
      if (n <= 2) return ["zero", "one", "two"][n]
      return within(n100, 3, 10) ? "few" : within(n100, 11, 99) ? "many" : "other"
    default:
      return n === 1 ? "one" : "other"
  }
}

// The categories a complete plural entry needs in a language.
function pluralCategories(code) {
  const seen = new Set(["other"])
  for (let n = 0; n <= 1000; n++) seen.add(pluralCategory(code, n))
  seen.add(pluralCategory(code, 1000000))
  return ["zero", "one", "two", "few", "many", "other"].filter((c) => seen.has(c))
}

function readCatalog(code) {
  const file = path.join(I18N, code + ".json")
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {}
}

function catalogCodes() {
  return fs.readdirSync(I18N).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort()
}

function pick(entry, code, count) {
  if (typeof entry === "string") return entry
  if (!entry || typeof entry !== "object") return undefined
  const form = entry[pluralCategory(code, count)]
  if (typeof form === "string" && form.length > 0) return form
  return typeof entry.other === "string" ? entry.other : undefined
}

// Omarchy's Numbers.format: the registry's decimal separator and digits,
// ungrouped.
function formatNumber(value, decimals, decimal, zeroDigit) {
  const number = Number(value)
  if (!isFinite(number)) return String(value)
  let text = decimals === undefined ? String(number) : number.toFixed(decimals)
  if (decimal && decimal !== ".") text = text.replace(".", decimal)
  if (zeroDigit && zeroDigit !== "0") {
    const zero = zeroDigit.charCodeAt(0)
    text = text.replace(/[0-9]/g, (digit) => String.fromCharCode(zero + digit.charCodeAt(0) - 48))
  }
  return text
}

function lookup(language, options) {
  options = options || {}
  const read = (code) => (options.catalogs ? options.catalogs[code] || {} : readCatalog(code))
  const base = language.split("-")[0]
  const layers = [[read(language), language]]
  if (base !== language) layers.push([read(base), base])
  if (language !== "en") layers.push([read("en"), "en"])
  const number = Object.assign({}, REGISTRY.en, REGISTRY[language], options)

  return {
    language,
    t(key) {
      for (const [catalog] of layers) {
        let value = catalog[key]
        if (value && typeof value === "object") value = value.other
        if (typeof value === "string" && value.length > 0) return value
      }
      return key
    },
    tn(key, count) {
      for (const [catalog, code] of layers) {
        const value = pick(catalog[key], code, count)
        if (typeof value === "string" && value.length > 0) return value
      }
      return key
    },
    number(value, decimals) {
      return formatNumber(value, decimals, number.decimal, number.zeroDigit)
    },
    // Language.qml reads the Arabic catalog's file through Model.
    arabic: load("lib/Model.js").catalogLookup(fs.readFileSync(path.join(I18N, "ar.json"), "utf8")),
    clock: CLOCKS[number.formatLocale]
  }
}

module.exports = { lookup, readCatalog, catalogCodes, pluralCategories }
