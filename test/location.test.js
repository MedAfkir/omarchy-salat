// The location, through Model (lib/Model.js): where it comes from (Omarchy's
// weather location, a city found by the search, coordinates typed by hand),
// the settings view's Location section, and the city search: the command it
// runs, only once something is typed, and the answers it gets, recorded from
// Open-Meteo in test/fixtures/geocoding (see the README there). test/run.js
// pins the Europe/Paris time zone before loading this file.

const assert = require("assert")
const fs = require("fs")
const path = require("path")
const { load } = require("./qmljs")
const { lookup } = require("./translations")

const Model = load("lib/Model.js")

const en = lookup("en")
const fr = lookup("fr")
const ar = lookup("ar")

const LYON = '{"name":"Lyon","latitude":45.76,"longitude":4.84}'

function settings(location) {
  return Model.parseConfig(JSON.stringify({ location }))
}

module.exports = function run(report) {
  // ---- where the location comes from
  const weather = Model.parseWeatherLocation(LYON)
  const paris = { name: "Paris", latitude: 48.8566, longitude: 2.3522 }
  // Omarchy's weather location to start with.
  assert.strictEqual(Model.defaults().location.source, "omarchy")
  assert.strictEqual(Model.effectiveLocation(Model.defaults(), weather).name, "Lyon")
  assert.strictEqual(Model.effectiveLocation(Model.defaults(), null), null)
  // A v0.1 file has no source: its coordinates are the location, as before.
  const v01 = settings(paris)
  assert.strictEqual(v01.location.source, "coordinates")
  assert.strictEqual(Model.effectiveLocation(v01, weather).name, "Paris", "the settings' coordinates first")
  assert.strictEqual(settings({ name: "", latitude: null, longitude: null }).location.source, "omarchy")
  // A city found by the search, or coordinates typed: they come first.
  for (const source of ["search", "coordinates"]) {
    const chosen = settings({ ...paris, source })
    assert.strictEqual(chosen.location.source, source)
    assert.deepStrictEqual(Model.effectiveLocation(chosen, weather),
      { name: "Paris", latitude: 48.8566, longitude: 2.3522, source: "config" })
    // Not given yet: Omarchy's weather location meanwhile.
    assert.strictEqual(Model.effectiveLocation(settings({ source, latitude: 48.8566 }), weather).name, "Lyon", source)
  }
  // Coordinates written by hand in a file that says Omarchy's weather
  // location (the file the plugin writes on first run): the coordinates.
  const handWritten = settings({ ...paris, source: "omarchy" })
  assert.strictEqual(handWritten.location.source, "coordinates")
  assert.strictEqual(Model.effectiveLocation(handWritten, weather).name, "Paris")
  assert.strictEqual(settings({ ...paris, source: "ip" }).location.source, "coordinates", "an unknown source")
  assert.strictEqual(Model.parseConfig(Model.serializeConfig(settings({ ...paris, source: "search" }))).location.source,
    "search", "kept in the file")
  report("source: Omarchy's weather location to start with; a city found or coordinates typed first, "
    + "the weather location until they are given; coordinates written by hand, or in a v0.1 file, kept as they were")

  // ---- the settings view: a Location section first, the source as chips,
  // then, for a city, the search; for coordinates, latitude and longitude
  const listed = (config) => Model.settingsFields(config)
    .filter((f) => f.section === "location").map((f) => [f.path, f.kind, f.value])
  const start = Model.defaults()
  assert.deepStrictEqual(listed(start), [["location.source", "choice", "omarchy"]])
  assert.deepStrictEqual(listed(settings({ ...paris, source: "search" })),
    [["location.source", "choice", "search"], ["location.search", "search", ""]])
  assert.deepStrictEqual(listed(settings({ ...paris, source: "coordinates" })),
    [["location.source", "choice", "coordinates"], ["location.latitude", "number", 48.8566],
      ["location.longitude", "number", 2.3522]])
  assert.deepStrictEqual(listed(settings({ source: "coordinates" })).slice(1).map((f) => f[2]), [null, null], "not given yet")
  for (const source of ["omarchy", "search", "coordinates"]) {
    const config = settings({ ...paris, source })
    const paths = Model.settingsFields(config).map((f) => f.path)
    assert.strictEqual(paths[listed(config).length], "method", `${source}: before the calculation`)
  }
  const sourceField = Model.settingsFields(start)[0]
  assert.deepStrictEqual(sourceField.options, ["omarchy", "search", "coordinates"])
  assert.strictEqual(sourceField.presets, true, "chips")
  // Its texts.
  const texts = (tr) => [Model.sectionTitle("location", tr), Model.fieldHeading(sourceField, tr)]
    .concat(sourceField.options.map((option) => Model.optionLabel(sourceField, option, tr)))
  assert.deepStrictEqual(texts(en), ["Location", "Source", "Weather", "Search", "Coordinates"])
  assert.deepStrictEqual(texts(fr), ["Position", "Source", "Météo", "Recherche", "Coordonnées"])
  assert.deepStrictEqual(texts(ar), ["الموقع", "المصدر", "الطقس", "البحث", "الإحداثيات"])
  const typed = Model.settingsFields(settings({ name: "", latitude: -33.8688, longitude: 151.2093, source: "coordinates" }))
    .filter((f) => f.section === "location").slice(1)
  const shown = (tr) => typed.map((f) => [Model.fieldLabel(f, tr), Model.fieldText(f, tr), Model.fieldUnit(f, tr)])
  assert.deepStrictEqual(shown(en), [["Latitude", "-33.8688", "°"], ["Longitude", "151.2093", "°"]])
  assert.deepStrictEqual(shown(fr), [["Latitude", "-33,8688", "°"], ["Longitude", "151,2093", "°"]])
  assert.deepStrictEqual(shown(ar), [["خط العرض", "-33.8688", "°"], ["خط الطول", "151.2093", "°"]])
  const empty = Model.settingsFields(settings({ source: "coordinates" })).filter((f) => f.section === "location").slice(1)
  assert.deepStrictEqual(empty.map((f) => Model.fieldText(f, en)), ["", ""], "an empty field to type in")
  const search = Model.settingsFields(settings({ source: "search" })).find((f) => f.path === "location.search")
  assert.deepStrictEqual([en, fr, ar].map((tr) => Model.fieldLabel(search, tr)),
    ["Search for a city", "Rechercher une ville", "ابحث عن مدينة"])
  report("settings view: a Location section first, the source as chips; the search for a city, latitude and longitude "
    + "for coordinates; English, French, Arabic")

  // ---- changing the source, typing coordinates
  const found = settings({ ...paris, source: "search" })
  const toCoordinates = Model.cycleSetting(found, "location.source")
  assert.strictEqual(toCoordinates.problem, null)
  assert.deepStrictEqual(toCoordinates.config.location,
    { source: "coordinates", name: "Paris", latitude: 48.8566, longitude: 2.3522 }, "the place kept, to type over")
  // Back to Omarchy's weather location: the place goes, so that the weather
  // location is the one in use, or none.
  const toOmarchy = Model.applySetting(found, "location.source", "omarchy").config
  assert.deepStrictEqual(toOmarchy.location, { source: "omarchy", name: "", latitude: null, longitude: null })
  assert.strictEqual(Model.effectiveLocation(toOmarchy, weather).name, "Lyon")
  assert.strictEqual(Model.effectiveLocation(toOmarchy, null), null)
  assert.strictEqual(Model.applySetting(found, "location.source", "ip").problem.path, "location.source")
  // Typed the language's way; the place's name goes, the coordinates no
  // longer being its own.
  const typing = toCoordinates.config
  const mecca = Model.applySetting(Model.applySetting(typing, "location.latitude", "21,4225").config,
    "location.longitude", "٣٩٫٨٢٦٢")
  assert.strictEqual(mecca.problem, null)
  assert.deepStrictEqual(mecca.config.location, { source: "coordinates", name: "", latitude: 21.4225, longitude: 39.8262 })
  assert.strictEqual(Model.effectiveLocation(mecca.config, weather).latitude, 21.4225)
  assert.strictEqual(Model.locationText(Model.effectiveLocation(mecca.config, weather), en), "21.422, 39.826")
  // The bar's times follow: Mecca's Dhuhr, not Paris's.
  const noon = new Date(2026, 11, 3, 9, 0)
  const dhuhr = (config) => Model.buildDay(noon, config, Model.effectiveLocation(config, weather)).rows[2].date
  assert.notStrictEqual(dhuhr(mecca.config).getTime(), dhuhr(typing).getTime())
  // adhan-js has it at 12:11 in Mecca (09:11 UTC); within a minute, as the
  // conformance tests allow.
  assert.ok(Math.abs(dhuhr(mecca.config).getTime() - Date.UTC(2026, 11, 3, 9, 11)) <= 60000, "Mecca's Dhuhr")
  // Within the bounds, a number alone.
  const why = (path, value, tr) => Model.problemText(Model.applySetting(typing, path, value).problem, tr)
  assert.strictEqual(why("location.latitude", "91", en), "Latitude: enter a number from -90 to 90.")
  assert.strictEqual(why("location.longitude", "-180.5", fr), "Longitude : entrez un nombre de -180 à 180.")
  assert.strictEqual(why("location.latitude", "48°51'N", ar), "خط العرض: أدخل رقمًا من -90 إلى 90.")
  assert.strictEqual(Model.applySetting(typing, "location.latitude", "").problem.path, "location.latitude")
  assert.strictEqual(Model.applySetting(typing, "location.longitude", "180").config.location.longitude, 180)
  // h and l do not move a coordinate.
  for (const config of [typing, settings({ source: "coordinates" })]) {
    const stepped = Model.stepSetting(config, "location.latitude", 1)
    assert.strictEqual(stepped.problem, null)
    assert.strictEqual(Model.serializeConfig(stepped.config), Model.serializeConfig(config))
  }
  // In the file, as typed.
  assert.deepStrictEqual(Model.parseConfig(Model.serializeConfig(mecca.config)).location, mecca.config.location)
  report("a city's place kept to type over, dropped back to Omarchy's weather location; coordinates typed the language's way, within the bounds, the name going; "
    + "the times follow; kept in the file")

  // ---- the city search's command: none until two characters are typed, so
  // nothing reaches the network before; then Open-Meteo's geocoding, asked
  // for names in Omarchy's language, through curl, the text typed a single
  // argument of it, encoded, never read by a shell
  for (const typed of ["", " ", "P", " P ", "\t\t", null, undefined])
    assert.strictEqual(Model.searchCommand(typed, en), null, JSON.stringify(typed))
  assert.deepStrictEqual(Model.searchCommand("  São Paulo & co ", fr), ["curl", "--silent", "--max-time", "10",
    "https://geocoding-api.open-meteo.com/v1/search?name=S%C3%A3o%20Paulo%20%26%20co&count=10&language=fr&format=json"])
  const asked = (tr) => /&language=([^&]*)&/.exec(Model.searchCommand("Paris", tr)[4])[1]
  assert.strictEqual(asked(Model.reader(ar, Model.defaults())), "ar", "as the surfaces read the language")
  assert.strictEqual(asked(lookup("pt-BR")), "pt", "its base language")
  assert.strictEqual(asked({ t: en.t }), "en", "English without a language")
  assert.ok(Model.searchCommand("Pa", en), "two characters are enough")
  report("search command: nothing under two characters; Open-Meteo through curl, the text encoded, "
    + "names asked for in Omarchy's language")

  // ---- the search's answer: curl's exit code and what it printed, recorded
  const answer = (name, exitCode) => Model.searchAnswer(exitCode || 0, recorded(name))
  const places = (name, tr) => answer(name).places.map((place) => {
    const text = Model.placeText(place, tr)
    return [text.name, text.details]
  })
  const parisEn = answer("paris-en")
  assert.strictEqual(parisEn.status, "found")
  assert.strictEqual(parisEn.places.length, 10)
  assert.deepStrictEqual(parisEn.places[0],
    { name: "Paris", region: "Île-de-France Region", country: "France", latitude: 48.85341, longitude: 2.3488 })
  // Namesakes, in several countries: the region and the country tell them
  // apart.
  assert.deepStrictEqual(places("paris-en", en).slice(0, 3),
    [["Paris", "Île-de-France Region, France"], ["Paris", "Texas, United States"], ["Paris", "Tennessee, United States"]])
  assert.deepStrictEqual(places("paris-en", en)[9], ["París", "Herrera Province, Panama"])
  assert.deepStrictEqual(new Set(parisEn.places.map((p) => p.country)), new Set(["France", "United States", "Panama"]))
  // In Omarchy's language, as asked.
  assert.deepStrictEqual(places("paris-fr", fr).slice(0, 2), [["Paris", "Île-de-France, France"], ["Paris", "Texas, États-Unis"]])
  assert.deepStrictEqual(places("paris-ar", ar).slice(0, 2),
    [["باريس", "إيل دو فرانس، فرنسا"], ["باريس", "تكساس، الولايات المتحدة الأمريكية"]])
  // A place with no region: its country alone.
  assert.deepStrictEqual(places("singapore-en", en)[0], ["Singapore", "Singapore"])
  assert.deepStrictEqual(places("singapore-en", en)[2], ["Singapore", "Limpopo, South Africa"])
  // Nothing found, an error, an answer that is not one, no connection.
  assert.deepStrictEqual(answer("none"), { status: "none", places: [] })
  assert.deepStrictEqual(answer("error"), { status: "error", places: [] })
  for (const text of ["", "<html><body>502 Bad Gateway</body></html>", '{"results": "Paris"}', "[]"])
    assert.deepStrictEqual(Model.searchAnswer(0, text), { status: "error", places: [] }, text)
  // A place without its coordinates is left out.
  assert.deepStrictEqual(Model.searchAnswer(0, '{"results": [{"name": "Nowhere"}, {"name": "Paris", "latitude": 200, '
    + '"longitude": 2}]}'), { status: "none", places: [] })
  // curl could not reach the service: offline, the name not resolved (6),
  // no connection (7), too long (28).
  for (const exitCode of [6, 7, 28, 35])
    assert.deepStrictEqual(Model.searchAnswer(exitCode, ""), { status: "offline", places: [] }, `curl exit ${exitCode}`)
  report("search answers, recorded: places with their region and country, namesakes told apart, in the language asked; "
    + "nothing found, an error, no connection")

  // ---- a place picked: the location in use, in the file, the times following
  const texas = answer("paris-en").places[1]
  const picked = Model.pickPlace(Model.applySetting(start, "location.source", "search").config, texas)
  assert.strictEqual(picked.problem, null)
  assert.deepStrictEqual(picked.config.location, { source: "search", name: "Paris", latitude: 33.66094, longitude: -95.55551 })
  assert.deepStrictEqual(Model.parseConfig(Model.serializeConfig(picked.config)).location, picked.config.location)
  assert.deepStrictEqual(Model.effectiveLocation(picked.config, weather),
    { name: "Paris", latitude: 33.66094, longitude: -95.55551, source: "config" }, "before Omarchy's weather location")
  assert.strictEqual(picked.config.method, start.method, "the rest kept")
  // Picked from coordinates or Omarchy's weather location, the search is the
  // source now.
  assert.strictEqual(Model.pickPlace(mecca.config, texas).config.location.source, "search")
  assert.strictEqual(Model.pickPlace(start, texas).config.location.source, "search")
  report("a place picked: its name and coordinates in the file, the location in use, the rest kept")

  // ---- what the search says under its line, as it goes
  const status = (state, tr) => Model.searchStatusText(state, "Qzxvq", tr)
  assert.deepStrictEqual(["idle", "searching", "found", "none", "offline", "error"].map((state) => status(state, en)), [
    "Type at least two letters. Only what you type is sent, to Open-Meteo.",
    "Searching…",
    "",
    "No place found for “Qzxvq”.",
    "Cannot reach the city search: check your connection, or enter coordinates.",
    "The city search did not answer. Try again later, or enter coordinates."])
  assert.deepStrictEqual(["idle", "searching", "found", "none", "offline", "error"].map((state) => status(state, fr)), [
    "Tapez au moins deux lettres. Seul ce que vous tapez est envoyé, à Open-Meteo.",
    "Recherche…",
    "",
    "Aucun lieu trouvé pour « Qzxvq ».",
    "Impossible de joindre la recherche de villes : vérifiez votre connexion, ou saisissez des coordonnées.",
    "La recherche de villes n'a pas répondu. Réessayez plus tard, ou saisissez des coordonnées."])
  assert.deepStrictEqual(["idle", "searching", "found", "none", "offline", "error"].map((state) => status(state, ar)), [
    "اكتب حرفين على الأقل. لا يُرسَل إلا ما تكتبه، إلى Open-Meteo.",
    "جارٍ البحث…",
    "",
    "لم يُعثَر على مكان باسم «Qzxvq».",
    "تعذّر الوصول إلى البحث عن المدن: تحقّق من اتصالك، أو أدخل الإحداثيات.",
    "لم يستجب البحث عن المدن. أعد المحاولة لاحقًا، أو أدخل الإحداثيات."])
  report("search status: a hint to start, searching, nothing found, no connection, an error; English, French, Arabic")

  // ---- under the source's chips: the location in use, or how to give one
  const now = new Date(2026, 11, 3, 12, 0)
  const note = (config, weatherLocation, tr) => {
    const day = Model.buildDay(now, config, Model.effectiveLocation(config, weatherLocation))
    return Model.fieldNote(Model.settingsFields(config)[0], now, day, config, tr)
  }
  assert.strictEqual(note(start, weather, en), "In use: Lyon · 45.760, 4.840 (Omarchy weather location)")
  assert.strictEqual(note(picked.config, weather, en), "In use: Paris · 33.661, -95.556")
  assert.strictEqual(note(mecca.config, weather, en), "In use: 21.422, 39.826")
  assert.strictEqual(note(picked.config, weather, fr), "Position utilisée : Paris · 33,661 ; -95,556")
  assert.strictEqual(note(start, weather, ar), "الموقع المستخدَم: Lyon · 45.760، 4.840 (موقع الطقس في Omarchy)")
  // Nothing in use: what the source needs.
  assert.deepStrictEqual([start, settings({ source: "search" }), settings({ source: "coordinates" })]
    .map((config) => note(config, null, en)), [
    "Omarchy has no weather location yet: set one from its weather panel, or choose Search.",
    "Search for your city below.",
    "Enter your latitude and longitude below."])
  assert.deepStrictEqual([start, settings({ source: "search" }), settings({ source: "coordinates" })]
    .map((config) => note(config, null, fr)), [
    "Omarchy n'a pas encore de position météo : réglez-la depuis son panneau météo, ou choisissez Recherche.",
    "Recherchez votre ville ci-dessous.",
    "Saisissez votre latitude et votre longitude ci-dessous."])
  assert.deepStrictEqual([start, settings({ source: "search" }), settings({ source: "coordinates" })]
    .map((config) => note(config, null, ar)), [
    "لا يوجد بعد موقع للطقس في Omarchy: اضبطه من لوحة الطقس، أو اختر البحث.",
    "ابحث عن مدينتك أدناه.",
    "أدخل خط العرض وخط الطول أدناه."])
  // Coordinates not given yet: Omarchy's weather location meanwhile, said so.
  assert.strictEqual(note(settings({ source: "coordinates" }), weather, en),
    "In use: Lyon · 45.760, 4.840 (Omarchy weather location)")
  report("under the source: the location in use and where it comes from, or what to do without one; "
    + "English, French, Arabic")
}

function recorded(name) {
  return fs.readFileSync(path.join(__dirname, "fixtures", "geocoding", name + ".json"), "utf8")
}
