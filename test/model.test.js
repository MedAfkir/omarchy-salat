// Model tests (lib/Model.js): settings, the day of prayers, the sky window,
// texts and notifications. test/run.js pins the Europe/Paris time zone before
// loading this file.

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

// The times below were worked out with the Muslims of France's method, the
// default before the method suggestion (test/suggestion.test.js).
function config(overrides) {
  return Model.normalize(Object.assign(Model.defaults(), { method: "france12" }, overrides || {}))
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
  assert.strictEqual(Model.parseConfig('{"method": "unknown"}').method, "mwl")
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
  // Prayer names in the language's own words, times on the format locale's
  // clock, unless the settings say otherwise.
  assert.strictEqual(d.prayerNames, "local")
  assert.strictEqual(d.timeFormat, "auto")
  const chosen = Model.parseConfig('{"prayerNames": "transliteration", "timeFormat": "12h"}')
  assert.strictEqual(chosen.prayerNames, "transliteration")
  assert.strictEqual(chosen.timeFormat, "12h")
  const unknown = Model.parseConfig('{"prayerNames": "latin", "timeFormat": 24}')
  assert.strictEqual(unknown.prayerNames, "local")
  assert.strictEqual(unknown.timeFormat, "auto")
  report("settings: defaults, bounds, invalid JSON, prayer-name style and time format")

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

  // ---- the sky window: the sun's altitude at the instants of the day
  // The times are rounded to the minute, so the sun reaches each one's angle
  // within thirty seconds of it.
  const MINUTE = 60000
  // The sky at an instant, with the given settings, over Paris unless
  // another location is given.
  const skyAt = (ms, settings, location) => Model.sky(Model.buildDay(new Date(ms), settings, location || loc))
  const altitudeAt = (ms, settings) => skyAt(ms, settings).altitude
  const reachesWithinRounding = (date, angle, settings) => {
    const before = altitudeAt(date.getTime() - MINUTE / 2, settings)
    const after = altitudeAt(date.getTime() + MINUTE / 2, settings)
    return Math.min(before, after) <= angle && angle <= Math.max(before, after)
  }
  const HORIZON = -50 / 60
  const timesOf = (settings) =>
    Object.fromEntries(Model.buildDay(at(2026, 11, 30, 12, 0), settings, loc).rows.map((r) => [r.key, r.date]))
  const parisTimes = timesOf(cfg)
  const mwl = config({ location: PARIS, method: "mwl" })
  const mwlTimes = timesOf(mwl)
  const angleChecks = [
    ["Fajr, Muslims of France", parisTimes.fajr, -12, cfg],
    ["Isha, Muslims of France", parisTimes.isha, -12, cfg],
    ["sunrise", parisTimes.sunrise, HORIZON, cfg],
    ["Maghrib", parisTimes.maghrib, HORIZON, cfg],
    ["Fajr, Muslim World League", mwlTimes.fajr, -18, mwl],
    ["Isha, Muslim World League", mwlTimes.isha, -17, mwl]
  ]
  for (const [what, date, angle, settings] of angleChecks)
    assert.ok(reachesWithinRounding(date, angle, settings), `${what} (${Model.formatTime(date, en)}): the sun at ${angle}°`)
  // At Dhuhr, the day's highest: above a minute either side, and above the
  // whole day sampled every five minutes.
  const dhuhrMs = parisTimes.dhuhr.getTime()
  const dhuhrAltitude = altitudeAt(dhuhrMs, cfg)
  assert.ok(dhuhrAltitude > altitudeAt(dhuhrMs - MINUTE, cfg), "Dhuhr: higher than a minute before")
  assert.ok(dhuhrAltitude > altitudeAt(dhuhrMs + MINUTE, cfg), "Dhuhr: higher than a minute after")
  for (let t = at(2026, 11, 30, 0, 0).getTime(); t < at(2026, 12, 1, 0, 0).getTime(); t += 5 * MINUTE)
    assert.ok(altitudeAt(t, cfg) <= dhuhrAltitude, `Dhuhr higher than at ${new Date(t)}`)
  // The sky depends on the sun only, not on the method.
  assert.strictEqual(Model.sky(afternoon).altitude, altitudeAt(afternoon.now.getTime(), mwl))
  assert.strictEqual(Model.sky(null), null, "no location, no sky")
  report("sky: the sun at the method's angle at Fajr and Isha, on the horizon at sunrise and Maghrib, "
    + "at its highest at Dhuhr, within the minute rounding")

  // ---- the sky's colors, zenith and horizon, by the sun's altitude: the
  // ticket's table, written out again here as the independent reference.
  const colors = (altitude) => {
    const c = Model.skyColors(altitude)
    return [c.zenith, c.horizon]
  }
  const TABLE = [
    [-90, "#0b0c14", "#12131d"], [-18, "#0d0f1c", "#1a1b2e"], [-12, "#121530", "#2a2850"],
    [-6, "#1c2048", "#53406f"], [-2, "#2a3263", "#a35f7c"], [1, "#34488a", "#d9845f"],
    [6, "#3f5fa8", "#e0a46c"], [15, "#4870c0", "#a9b9d8"], [90, "#3d6fd6", "#8ab4f0"]
  ]
  for (const [altitude, zenith, horizon] of TABLE)
    assert.deepStrictEqual(colors(altitude), [zenith, horizon], `the table at ${altitude}°`)
  // Between two rows, each channel blends linearly (worked by hand from the
  // table, halves rounded up).
  assert.deepStrictEqual(colors(-54), ["#0c0e18", "#161726"], "halfway between -90° and -18°")
  assert.deepStrictEqual(colors(-9), ["#171b3c", "#3f3460"], "halfway between -12° and -6°")
  assert.deepStrictEqual(colors(-10)[0], "#151938", "a third of the way from -12° to -6°")
  assert.deepStrictEqual(colors(52.5), ["#4370cb", "#9ab7e4"], "halfway between 15° and 90°")
  // The window's sky at the instants of the day: the table's colors at Fajr
  // (12° and 18° below the horizon), within a step of a channel since the sun
  // is there only to the minute.
  const near = (got, want) => [1, 3, 5].every((i) =>
    Math.abs(parseInt(got.slice(i, i + 2), 16) - parseInt(want.slice(i, i + 2), 16)) <= 1)
  for (const [date, settings, zenith, horizon] of [
    [parisTimes.fajr, cfg, "#121530", "#2a2850"],
    [mwlTimes.fajr, mwl, "#0d0f1c", "#1a1b2e"]
  ]) {
    const fajrSky = skyAt(date.getTime(), settings)
    assert.ok(near(fajrSky.zenith, zenith) && near(fajrSky.horizon, horizon),
      `at ${Model.formatTime(date, en)}: ${fajrSky.zenith} ${fajrSky.horizon}, expected about ${zenith} ${horizon}`)
  }
  report("sky colors: the table at its altitudes, linear blends between them, at the instants of the day")

  // ---- the altitude label, in the window's top end corner: a sun glyph and
  // the altitude in whole degrees, in the language's digits. At 14:00 on
  // 30 November the sun stands 17.2° above Paris (JPL Horizons), and at Fajr
  // 12° below.
  const SUN = "\uf185" // Model's sun glyph, from the Nerd Fonts
  const afternoonSky = Model.sky(afternoon)
  const fajrSky = skyAt(parisTimes.fajr.getTime(), cfg)
  assert.strictEqual(Model.altitudeText(afternoonSky, en), `${SUN} 17°`)
  assert.strictEqual(Model.altitudeText(afternoonSky, fr), `${SUN} 17°`)
  assert.strictEqual(Model.altitudeText(afternoonSky, ar), `${SUN} 17°`)
  assert.strictEqual(Model.altitudeText(fajrSky, en), `${SUN} -12°`)
  assert.strictEqual(Model.altitudeText(fajrSky, ar), `${SUN} -12°`)
  assert.strictEqual(Model.altitudeText(afternoonSky, lookup("fa")), `${SUN} ۱۷°`)
  assert.strictEqual(Model.altitudeText(fajrSky, lookup("fa")), `${SUN} -۱۲°`)
  assert.strictEqual(Model.altitudeText(null, en), "", "no location, no label")
  // Just below the horizon the sun rounds to 0°, never "-0°".
  for (let t = at(2026, 11, 30, 0, 0).getTime(); t < at(2026, 12, 1, 0, 0).getTime(); t += MINUTE)
    assert.doesNotMatch(Model.altitudeText(skyAt(t, cfg), en), /-0°/)
  report("altitude label: a sun and whole degrees, in the language's digits; English, French, Arabic, Persian")

  // ---- the sun in its course across the window: it shows while it stands
  // above -3°, by day and through the first and last of twilight.
  const DAY_START = at(2026, 11, 30, 0, 0).getTime()
  const DAY_END = at(2026, 12, 1, 0, 0).getTime()
  assert.strictEqual(Model.sky(afternoon).body, "sun", "14:00")
  assert.strictEqual(skyAt(at(2026, 11, 30, 8, 10).getTime(), cfg).body, "sun", "08:10, -2.4°, before sunrise")
  assert.notStrictEqual(Model.sky(morning).body, "sun", "08:00, -3.8°")
  assert.notStrictEqual(Model.sky(night).body, "sun", "23:30")
  assert.notStrictEqual(Model.sky(dawn).body, "sun", "05:55, before Fajr")
  // The sun's course over Paris that day, minute by minute.
  const course = []
  for (let t = DAY_START; t < DAY_END; t += MINUTE) {
    const s = skyAt(t, cfg)
    assert.strictEqual(s.body === "sun", s.altitude > -3, `the sun at ${s.altitude.toFixed(2)}° at ${new Date(t)}`)
    if (s.body === "sun") course.push({ t, altitude: s.altitude, across: s.position.across, up: s.position.up })
  }
  report("the sun: shows by day and not at night, while it stands above -3°")

  // How high it stands, from the horizon (0) to the top of its course (1),
  // and below the horizon down to -1, where it gives way at -3°: on the
  // horizon at sunrise and Maghrib within the minute rounding of the times,
  // at the top at Dhuhr, higher as it climbs.
  const sunPosition = (ms, settings) => skyAt(ms, settings || cfg).position
  const upAt = (ms) => sunPosition(ms).up
  const sunriseMs = parisTimes.sunrise.getTime()
  const maghribMs = parisTimes.maghrib.getTime()
  assert.ok(upAt(sunriseMs - MINUTE / 2) <= 0 && 0 <= upAt(sunriseMs + MINUTE / 2), "on the horizon at sunrise")
  assert.ok(upAt(maghribMs - MINUTE / 2) >= 0 && 0 >= upAt(maghribMs + MINUTE / 2), "on the horizon at Maghrib")
  assert.ok(upAt(dhuhrMs) > 0.9999, `at the top at Dhuhr: ${upAt(dhuhrMs)}`)
  for (const p of course) {
    assert.ok(p.up >= -1 && p.up <= 1, `up ${p.up} at ${new Date(p.t)}`)
    assert.strictEqual(p.up >= 0, p.altitude >= HORIZON, `above the horizon or below it at ${new Date(p.t)}`)
  }
  for (let i = 1; i < course.length; i++)
    assert.ok(Math.sign(course[i].up - course[i - 1].up) === Math.sign(course[i].altitude - course[i - 1].altitude),
      `higher as it climbs, lower as it sinks, at ${new Date(course[i].t)}`)
  assert.ok(Math.min(...course.map((p) => p.up)) < -0.9, "it sinks behind the ground before it gives way")
  // The real sun's course: a method that moves sunrise and Maghrib (Turkey's,
  // by 7 minutes) or the user's offsets do not move it.
  const shifted = config({ location: PARIS, method: "turkey", offsets: { sunrise: -20, maghrib: 15 } })
  for (const ms of [sunriseMs, dhuhrMs, maghribMs])
    assert.deepStrictEqual(sunPosition(ms, shifted), sunPosition(ms), `the same sun at ${new Date(ms)}`)
  report("the sun: on the horizon at sunrise and Maghrib, at the top at Dhuhr, behind the ground below the horizon")

  // Across the window, from its start edge (0) to its end edge (1): from
  // 40 minutes before sunrise (08:21) to 40 minutes after sunset (16:57),
  // worked out from the listed times, within a minute and a half of them.
  const courseFrom = sunriseMs - 40 * MINUTE
  const courseTo = maghribMs + 40 * MINUTE
  for (const [what, date] of [
    ["08:10, before sunrise", at(2026, 11, 30, 8, 10)], ["sunrise", parisTimes.sunrise], ["Dhuhr", parisTimes.dhuhr],
    ["Asr", parisTimes.asr], ["Maghrib", parisTimes.maghrib], ["17:10, after Maghrib", at(2026, 11, 30, 17, 10)]
  ]) {
    const expected = (date.getTime() - courseFrom) / (courseTo - courseFrom)
    const across = sunPosition(date.getTime()).across
    assert.ok(Math.abs(across - expected) <= 1.5 * MINUTE / (courseTo - courseFrom),
      `${what} (${Model.formatTime(date, en)}): ${across.toFixed(4)} across, expected ${expected.toFixed(4)}`)
  }
  assert.ok(Math.abs(sunPosition(dhuhrMs).across - 0.5) < 0.005, "Dhuhr in the middle")
  for (const p of course) assert.ok(p.across >= 0 && p.across <= 1, `across ${p.across} at ${new Date(p.t)}`)
  for (let i = 1; i < course.length; i++)
    assert.ok(course[i].across > course[i - 1].across, `from start to end, at ${new Date(course[i].t)}`)
  report("the sun: across the window from 40 minutes before sunrise to 40 minutes after sunset, from start to end")

  // Beyond the polar circle the sun may neither rise nor set: in Tromsø on
  // 1 December it stays below the horizon, but above -3° around noon; on
  // 21 June it never sets. Its course then follows the hour angle, solar
  // noon in the middle: a 24th of the window an hour.
  const TROMSO = { name: "Tromsø", latitude: 69.6492, longitude: 18.9553 }
  const tromso = config({ location: TROMSO })
  const tromsoSky = (date) => skyAt(date.getTime(), tromso, Model.effectiveLocation(tromso, null))
  for (const [what, y, m, d] of [["no sunrise, 1 December", 2026, 12, 1], ["no sunset, 21 June", 2026, 6, 21]]) {
    const shown = []
    for (let t = at(y, m, d, 0, 0).getTime(); t < at(y, m, d + 1, 0, 0).getTime(); t += MINUTE) {
      const s = tromsoSky(new Date(t))
      if (s.body !== "sun") continue
      const { across, up } = s.position
      assert.ok(across >= 0 && across <= 1 && up >= -1 && up <= 1, `${what}: ${across}, ${up} at ${new Date(t)}`)
      shown.push({ t, altitude: s.altitude, across, up })
    }
    assert.ok(shown.length > 0, `${what}: the sun shows`)
    const noon = shown.reduce((a, b) => (b.altitude > a.altitude ? b : a))
    assert.ok(Math.abs(noon.across - 0.5) < 0.002, `${what}: solar noon in the middle, ${noon.across}`)
    const hourLater = shown.find((p) => p.t === noon.t + 60 * MINUTE)
    assert.ok(Math.abs(hourLater.across - noon.across - 1 / 24) < 0.0005, `${what}: a 24th of the window an hour`)
  }
  const polarNight = tromsoSky(at(2026, 12, 1, 11, 33))
  assert.ok(polarNight.position.up < 0, "1 December: the sun at noon stays behind the ground")
  for (let t = at(2026, 6, 21, 0, 0).getTime(); t < at(2026, 6, 22, 0, 0).getTime(); t += 10 * MINUTE)
    assert.ok(tromsoSky(new Date(t)).position.up > 0, `21 June: above the horizon at ${new Date(t)}`)
  // On the last days before the polar night the sun barely rises (0.6° at
  // most in Tromsø on 20 November): it stays low in the window rather than
  // standing at the top, and from day to day its noon height goes down
  // smoothly into the polar night, behind the ground.
  let previousNoon = null
  for (let d = 20; d <= 30; d++) {
    let noonSky = null
    for (let t = at(2026, 11, d, 10, 0).getTime(); t <= at(2026, 11, d, 13, 0).getTime(); t += 5 * MINUTE) {
      const s = tromsoSky(new Date(t))
      if (!noonSky || s.altitude > noonSky.altitude) noonSky = s
    }
    assert.ok(noonSky.position.up < 0.25, `${d} November: ${noonSky.position.up} at noon, ${noonSky.altitude.toFixed(2)}° high`)
    if (previousNoon !== null)
      assert.ok(Math.abs(noonSky.position.up - previousNoon) < 0.1, `${d} November: ${previousNoon} the day before, ${noonSky.position.up}`)
    previousNoon = noonSky.position.up
  }
  report("the sun beyond the polar circle: a position on days without sunrise or sunset, following the hour angle; "
    + "low when it barely rises")

  // ---- the moon by night: it shows while the sun stands at -3° or below,
  // in its place.
  assert.strictEqual(Model.sky(night).body, "moon", "23:30")
  assert.strictEqual(Model.sky(dawn).body, "moon", "05:55, before Fajr")
  assert.strictEqual(Model.sky(morning).body, "moon", "08:00, -3.8°")
  assert.notStrictEqual(Model.sky(afternoon).body, "moon", "14:00")
  for (let t = DAY_START; t < DAY_END; t += MINUTE) {
    const s = skyAt(t, cfg)
    assert.strictEqual(s.body, s.altitude > -3 ? "sun" : "moon", `${s.body} at ${s.altitude.toFixed(2)}° at ${new Date(t)}`)
  }
  report("the moon: shows at night and not by day, while the sun stands at -3° or below")

  // Across the window, from its start edge (0) to its end edge (1), over the
  // night from the last Maghrib (16:57 on 30 November) to the next sunrise
  // (08:22 on 1 December), worked out from the listed times, within a minute
  // and a half of them. Up, from the horizon (0) to the top of its course
  // (1), a half-sine arc over the night: at the top in the middle of the
  // night, sin 45° = 0.7071 high a quarter and three quarters of the way.
  const nightFrom = parisTimes.maghrib.getTime()
  const nightTo = night.schedule.find((e) => e.key === "sunrise" && e.dayOffset === 1).date.getTime()
  const nightTime = (fraction) => nightFrom + fraction * (nightTo - nightFrom)
  const moonAt = (ms, settings, location) => {
    const s = skyAt(ms, settings || cfg, location)
    assert.strictEqual(s.body, "moon", `the moon at ${new Date(ms)}`)
    return s
  }
  const withinNight = 1.5 * MINUTE / (nightTo - nightFrom)
  for (const [what, date] of [
    ["Isha", parisTimes.isha], ["23:30", night.now], ["00:30", afterMidnight.now], ["05:55", at(2026, 12, 1, 5, 55)],
    ["Fajr", night.next.date], ["08:00", at(2026, 12, 1, 8, 0)]
  ]) {
    const expected = (date.getTime() - nightFrom) / (nightTo - nightFrom)
    const across = moonAt(date.getTime()).position.across
    assert.ok(Math.abs(across - expected) <= withinNight,
      `${what} (${Model.formatTime(date, en)}): ${across.toFixed(4)} across, expected ${expected.toFixed(4)}`)
  }
  for (const [what, fraction, up] of [["a quarter", 0.25, 0.7071], ["the middle", 0.5, 1], ["three quarters", 0.75, 0.7071]]) {
    const position = moonAt(nightTime(fraction)).position
    assert.ok(Math.abs(position.across - fraction) <= withinNight, `${what} of the night: ${position.across} across`)
    assert.ok(Math.abs(position.up - up) <= 0.005, `${what} of the night: ${position.up} up, expected ${up}`)
  }
  // Within the window all night, from start to end, rising to the middle of
  // the night and sinking after it.
  const moonCourse = []
  for (let t = nightFrom; t <= nightTo; t += MINUTE) {
    const s = skyAt(t, cfg)
    if (s.body !== "moon") continue
    const { across, up } = s.position
    assert.ok(across >= 0 && across <= 1 && up >= 0 && up <= 1, `${across}, ${up} at ${new Date(t)}`)
    moonCourse.push({ t, across, up })
  }
  assert.ok(moonCourse.length > 14 * 60, `the moon shows most of the night: ${moonCourse.length} minutes`)
  for (let i = 1; i < moonCourse.length; i++) {
    const [a, b] = [moonCourse[i - 1], moonCourse[i]]
    assert.ok(b.across > a.across, `from start to end, at ${new Date(b.t)}`)
    assert.ok(b.t <= nightTime(0.5) ? b.up > a.up : b.up < a.up, `rising, then sinking, at ${new Date(b.t)}`)
  }
  // In Tromsø on 1 December the sun does not rise: the moon's course follows
  // the hour angle, solar midnight in the middle, at the top of its arc.
  const polarMoon = []
  for (let t = at(2026, 12, 1, 0, 0).getTime(); t < at(2026, 12, 2, 0, 0).getTime(); t += MINUTE) {
    const s = tromsoSky(new Date(t))
    if (s.body !== "moon") continue
    const { across, up } = s.position
    assert.ok(across >= 0 && across <= 1 && up >= 0 && up <= 1, `Tromsø: ${across}, ${up} at ${new Date(t)}`)
    polarMoon.push({ altitude: s.altitude, across, up })
  }
  assert.ok(polarMoon.length > 18 * 60, `Tromsø: the moon shows most of the day, ${polarMoon.length} minutes`)
  const solarMidnight = polarMoon.reduce((a, b) => (b.altitude < a.altitude ? b : a))
  assert.ok(Math.abs(solarMidnight.across - 0.5) < 0.002 && solarMidnight.up > 0.9999,
    `Tromsø: solar midnight in the middle, at the top, ${solarMidnight.across}, ${solarMidnight.up}`)
  report("the moon: across the window from the last Maghrib to the next sunrise, a half-sine arc over the night; "
    + "beyond the polar circle, by the hour angle")

  // Its phase, the real one (the USNO's dates), and the side it is lit on,
  // from the window's start edge so that a right-to-left layout mirrors it:
  // a waxing moon is lit on the right north of the equator, toward the end
  // edge where the sun has set, and on the left south of it. On the night of
  // 30 November it wanes, a few hours before its last quarter (06:08 UT on
  // 1 December): a little more than half lit. On 20 December it waxes,
  // between its first quarter (17 December) and full (24 December).
  const CAPE_TOWN = { name: "Cape Town", latitude: -33.9249, longitude: 18.4241 }
  const capeTown = config({ location: CAPE_TOWN })
  const capeTownMoon = (date) => moonAt(date.getTime(), capeTown, Model.effectiveLocation(capeTown, null)).moon
  const waning = Model.sky(night).moon
  assert.strictEqual(waning.waxing, false, "30 November: waning")
  assert.ok(waning.age > 0.5 && waning.age < 0.75, `30 November: ${waning.age}, between full and last quarter`)
  assert.ok(waning.illuminated > 0.5 && waning.illuminated < 0.6, `30 November: ${waning.illuminated} lit`)
  assert.strictEqual(waning.litSide, "start", "waning, north: lit on the left")
  assert.strictEqual(capeTownMoon(night.now).litSide, "end", "waning, south: lit on the right")
  const waxingNight = at(2026, 12, 20, 22, 0)
  const waxing = moonAt(waxingNight.getTime()).moon
  assert.strictEqual(waxing.waxing, true, "20 December: waxing")
  assert.ok(waxing.age > 0.25 && waxing.age < 0.5, `20 December: ${waxing.age}, between first quarter and full`)
  assert.ok(waxing.illuminated > 0.5 && waxing.illuminated < 1, `20 December: ${waxing.illuminated} lit`)
  assert.strictEqual(waxing.litSide, "end", "waxing, north: lit on the right")
  assert.strictEqual(capeTownMoon(waxingNight).litSide, "start", "waxing, south: lit on the left")
  // Full at 01:28 UT on 24 December, new at 00:52 UT on 9 December.
  assert.ok(moonAt(at(2026, 12, 24, 2, 28).getTime()).moon.illuminated > 0.99, "full moon")
  assert.ok(moonAt(at(2026, 12, 9, 1, 52).getTime()).moon.illuminated < 0.01, "new moon")
  assert.strictEqual(Model.sky(afternoon).moon, null, "by day, no moon")
  report("the moon: its real phase, lit on the right as it waxes in the north, on the left in the south")

  // ---- the stars: how visible they are, from none (0) to all (1), as the
  // sky darkens: none while the sun stands above -4°, all below -14°, fading
  // in between in proportion. At the listed times of methods whose angles
  // fall in between: 0.8 at Fajr for the Muslims of France (12° below), 0.5
  // and 0.2 at a custom Fajr and Isha 9° and 6° below; within the minute
  // rounding of the times.
  assert.strictEqual(skyAt(dhuhrMs, cfg).stars, 0, "at noon, none")
  assert.strictEqual(Model.sky(afternoon).stars, 0, "at 14:00, none")
  assert.strictEqual(skyAt(at(2026, 12, 1, 0, 0).getTime(), cfg).stars, 1, "at midnight, all")
  assert.strictEqual(skyAt(mwlTimes.fajr.getTime(), mwl).stars, 1, "at Fajr, 18° below, all")
  const twilight = config({ location: PARIS, method: "custom", custom: { fajrAngle: 9, ishaAngle: 6, ishaInterval: 0 } })
  const twilightTimes = timesOf(twilight)
  for (const [what, date, settings, expected] of [
    ["Fajr, 12° below", parisTimes.fajr, cfg, 0.8], ["Isha, 12° below", parisTimes.isha, cfg, 0.8],
    ["Fajr, 9° below", twilightTimes.fajr, twilight, 0.5], ["Isha, 6° below", twilightTimes.isha, twilight, 0.2]
  ]) {
    const stars = skyAt(date.getTime(), settings).stars
    assert.ok(Math.abs(stars - expected) <= 0.01, `${what} (${Model.formatTime(date, en)}): ${stars}, expected ${expected}`)
  }
  // Over the day, minute by minute: they fade out at dawn and come out at
  // dusk, more of them as the sun sinks.
  let fading = 0
  let previous = null
  for (let t = DAY_START; t < DAY_END; t += MINUTE) {
    const s = skyAt(t, cfg)
    assert.ok(s.stars >= 0 && s.stars <= 1, `${s.stars} at ${new Date(t)}`)
    assert.strictEqual(s.stars === 0, s.altitude >= -4, `none above -4°, at ${new Date(t)}`)
    assert.strictEqual(s.stars === 1, s.altitude <= -14, `all below -14°, at ${new Date(t)}`)
    if (s.stars > 0 && s.stars < 1) fading++
    if (previous && previous.stars > 0 && previous.stars < 1)
      assert.ok(Math.sign(s.stars - previous.stars) === Math.sign(previous.altitude - s.altitude),
        `more stars as the sun sinks, fewer as it climbs, at ${new Date(t)}`)
    previous = s
  }
  assert.ok(fading > 2 * 60, `fading through twilight: ${fading} minutes`)
  report("the stars: none at noon, all at midnight, fading through twilight between -4° and -14°")

  // The star field the panel repeats rather than invents: each star within
  // the window, across from its start edge (0) to its end edge (1), up from
  // the horizon (0) to its top edge (1), with a brightness from faint to
  // bright (1); spread over the whole sky, some fainter than others.
  const field = Model.STAR_FIELD
  assert.ok(field.length >= 20, `${field.length} stars`)
  for (const { across, up, brightness } of field)
    assert.ok(across >= 0 && across <= 1 && up > 0 && up < 1 && brightness > 0 && brightness <= 1,
      `a star at ${across}, ${up}, ${brightness} bright`)
  for (let q = 0; q < 4; q++) {
    const inQuarter = (value) => value >= q / 4 && value < (q + 1) / 4
    assert.ok(field.some((s) => inQuarter(s.across)), `stars across the ${q + 1}th quarter of the width`)
    assert.ok(field.some((s) => inQuarter(s.up)), `stars up the ${q + 1}th quarter of the height`)
  }
  const brightness = field.map((s) => s.brightness)
  assert.ok(Math.min(...brightness) < 0.6 && Math.max(...brightness) > 0.9, "faint stars and bright ones")
  report("the star field: within the window, spread over the sky, faint and bright")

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
  // The methods with a Maghrib by angle or by minutes after sunset, Isha by
  // minutes after that Maghrib.
  assert.strictEqual(Model.methodLabel(config({ method: "tehran" }), en), "Institute of Geophysics, Tehran (17.7° / 14°)")
  assert.strictEqual(Model.methodLabel(config({ method: "jafari" }), fr), "Jafari, Institut Leva, Qom (16° / 14°)")
  assert.strictEqual(Model.methodLabel(config({ method: "portugal" }), en), "Islamic Community of Lisbon (18° / 77 min)")
  assert.strictEqual(Model.methodLabel(config({ method: "morocco" }), ar), "المغرب (19° / 17°)")
  assert.strictEqual(Model.methodLabel(config({ method: "gulf" }), fr), "Région du Golfe (19,5° / 90 min)")
  // The Moonsighting Committee: 18°, within its seasonal bounds.
  assert.strictEqual(Model.methodLabel(config({ method: "moonsighting" }), en), "Moonsighting Committee (18°)")
  assert.strictEqual(Model.methodLabel(config({ method: "moonsighting", shafaq: "abyad" }), ar), "لجنة رؤية الهلال العالمية (18°)")
  for (const method of Model.METHOD_KEYS)
    for (const tr of [en, fr, ar])
      assert.doesNotMatch(Model.methodLabel(config({ method }), tr), /^method\./, `${method} has a name in ${tr.language}`)

  assert.strictEqual(Model.noLocationText(en),
    "No location set.\n\nSearch for your city in the settings (the gear below), set latitude and longitude in "
    + "~/.config/salat/config.json, or set Omarchy's weather location:\nomarchy-weather-location --set Paris 48.8566,2.3522")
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
  // Another method, other times: the Muslim World League's Maghrib at sunset,
  // Tehran's when the sun stands 4.5° below the horizon, 26 minutes later in
  // Paris on 30 November (adhan-js's times).
  const todayBy = (method) => Model.commandToday(Model.buildDay(at(2026, 11, 30, 14, 0), config({ location: PARIS, method }), loc), en)
  assert.strictEqual(todayBy("mwl"), "Fajr 06:27  Sunrise 08:21  Dhuhr 12:40  Asr 14:37  Maghrib 16:57  Isha 18:44")
  assert.strictEqual(todayBy("tehran"), "Fajr 06:29  Sunrise 08:21  Dhuhr 12:39  Asr 14:37  Maghrib 17:23  Isha 18:26")
  report("command line: next and today, English, French, Arabic; today follows the method")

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
  // digits. The Persian catalog has the prayer names alone, so the other
  // words are English.
  const fa = lookup("fa")
  assert.strictEqual(Model.barText(morning, cfg, fa), "طلوع آفتاب ۰۸:۲۱ · ۲۱ min")
  assert.strictEqual(Model.barText(dawn, cfg, fa), "صبح ۰۷:۰۵ · ۱h۱۰")
  assert.strictEqual(Model.tooltipText(afternoon, fa), "عصر at ۱۴:۳۷, in ۳۷ minutes")
  assert.strictEqual(Model.methodLabel(config({ method: "egypt" }), fa), "Egyptian General Authority of Survey (۱۹٫۵° / ۱۷٫۵°)")
  assert.strictEqual(Model.locationText(unnamed, fa), "۴۸٫۸۵۷, ۲٫۳۵۲")
  assert.strictEqual(Model.notificationText(reminder, fa).headline, "عصر in ۹ minutes")
  report("numbers: the language's digits and decimal separator; Persian prayer names, the rest in English")

  // ---- prayer names in the style the settings choose: the language's own
  // words (local), the Arabic catalog's whatever the language (arabic), or
  // the international transliteration whatever the language; Sunrise and
  // Jumu'a included.
  const tur = lookup("tr")
  const styled = (tr, prayerNames, overrides) => Model.reader(tr, config(Object.assign({ location: PARIS, prayerNames }, overrides)))
  const NAME_KEYS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha", "jumua"]
  const names = (tr, style) => NAME_KEYS.map((key) => Model.label(key, styled(tr, style)))
  const ARABIC = ["الفجر", "الشروق", "الظهر", "العصر", "المغرب", "العشاء", "الجمعة"]
  const TRANSLITERATED = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha", "Jumu'a"]
  assert.deepStrictEqual(names(en, "local"), ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha", "Jumu'a"])
  assert.deepStrictEqual(names(fr, "local"), ["Fajr", "Chourouq", "Dhohr", "Asr", "Maghrib", "Icha", "Joumou'a"])
  assert.deepStrictEqual(names(ar, "local"), ARABIC)
  assert.deepStrictEqual(names(tur, "local"), ["İmsak", "Güneş", "Öğle", "İkindi", "Akşam", "Yatsı", "Cuma"])
  for (const tr of [en, fr, ar, tur]) {
    assert.deepStrictEqual(names(tr, "arabic"), ARABIC, `${tr.language}: in Arabic`)
    assert.deepStrictEqual(names(tr, "transliteration"), TRANSLITERATED, `${tr.language}: transliterated`)
  }
  // The style reaches every text that names a prayer, and only the names: the
  // rest reads in the interface's language.
  assert.strictEqual(Model.barText(afternoon, countdownOnly, styled(fr, "arabic", { display: "countdown" })), "العصر dans 37 min")
  assert.strictEqual(Model.barText(afternoon, countdownOnly, styled(ar, "transliteration", { display: "countdown" })), "Asr بعد 37 د")
  assert.deepStrictEqual(Model.barLines(afternoon, styled(fr, "arabic")), ["عصر", "37min"])
  assert.deepStrictEqual(Model.barLines(afternoon, styled(ar, "transliteration")), ["Asr", "37د"])
  assert.deepStrictEqual(Model.barLines(afternoon, styled(tur, "local")), ["İki", "37min"])
  assert.strictEqual(Model.panelHeader(justAfter, styled(en, "arabic")).title, "Time for العصر")
  assert.strictEqual(Model.notificationText({ kind: "time", entry: sunrise, minutes: 0 }, styled(fr, "transliteration", { timeFormat: "24h" })).headline,
    "Sunrise · 08:21")
  assert.strictEqual(Model.commandNext(afternoon, styled(tur, "arabic", { timeFormat: "24h" })), "العصر 14:37 (in 37 minutes)")
  // Beside each name, the panel's list shows the Arabic one, unless the name
  // already reads in Arabic.
  const beside = (tr, style) => NAME_KEYS.map((key) => Model.arabicName(key, styled(tr, style)))
  const NONE = NAME_KEYS.map(() => "")
  assert.deepStrictEqual(beside(en, "local"), ARABIC)
  assert.deepStrictEqual(beside(fr, "local"), ARABIC)
  assert.deepStrictEqual(beside(tur, "local"), ARABIC)
  assert.deepStrictEqual(beside(ar, "local"), NONE)
  assert.deepStrictEqual(beside(en, "arabic"), NONE)
  assert.deepStrictEqual(beside(tur, "arabic"), NONE)
  assert.deepStrictEqual(beside(ar, "transliteration"), ARABIC)
  report("prayer names: local, Arabic or transliterated, in English, French, Arabic and Turkish, Sunrise and Jumu'a included; "
    + "the Arabic names beside them unless they read in Arabic")

  // ---- times on the clock the settings choose: auto follows the format
  // locale's own clock (12-hour for en-US and ar-AE, 24-hour for fr-FR and
  // tr-TR), 24h and 12h win over it. A 12-hour time reads the way Omarchy's
  // clock writes "h:mm AP": no leading zero, then the format locale's AM/PM
  // marker, in the language's digits.
  const clocked = (tr, timeFormat) => Model.reader(tr, config({ location: PARIS, timeFormat }))
  const times = (tr, timeFormat) => afternoon.rows.map((r) => Model.formatTime(r.date, clocked(tr, timeFormat)))
  const H24 = ["07:05", "08:21", "12:39", "14:37", "16:57", "18:13"]
  const H12 = ["7:05 AM", "8:21 AM", "12:39 PM", "2:37 PM", "4:57 PM", "6:13 PM"]
  assert.deepStrictEqual(times(en, "auto"), H12, "en-US: 12-hour")
  assert.deepStrictEqual(times(fr, "auto"), H24, "fr-FR: 24-hour")
  assert.deepStrictEqual(times(tur, "auto"), H24, "tr-TR: 24-hour")
  assert.deepStrictEqual(times(ar, "auto"), ["7:05 ص", "8:21 ص", "12:39 م", "2:37 م", "4:57 م", "6:13 م"], "ar-AE: 12-hour")
  assert.deepStrictEqual(times(en, "24h"), H24, "24h wins over en-US")
  assert.deepStrictEqual(times(ar, "24h"), H24, "24h wins over ar-AE")
  assert.deepStrictEqual(times(fr, "12h"), H12, "12h wins over fr-FR")
  assert.deepStrictEqual(times(tur, "12h"), ["7:05 ÖÖ", "8:21 ÖÖ", "12:39 ÖS", "2:37 ÖS", "4:57 ÖS", "6:13 ÖS"], "tr-TR markers")
  assert.deepStrictEqual(times(fa, "12h").slice(2, 4), ["۱۲:۳۹ ب.ظ.", "۲:۳۷ ب.ظ."], "fa-IR markers, Persian digits")
  assert.deepStrictEqual(times(fa, "auto").slice(2, 4), ["۱۲:۳۹", "۱۴:۳۷"], "fa-IR: 24-hour")
  // Past midnight on a 12-hour clock: 12, not 0 (Isha at 00:49 in Stockholm).
  assert.strictEqual(Model.formatTime(lateIsha.rows[5].date, clocked(en, "auto")), "12:49 AM")
  // Every text that gives a time takes the clock: the bar, the tooltip, the
  // panel's header, the notifications and the command line.
  const en12 = clocked(en, "auto")
  assert.strictEqual(Model.barText(afternoon, cfg, en12), "Asr 2:37 PM · 37 min")
  assert.strictEqual(Model.tooltipText(afternoon, en12), "Asr at 2:37 PM, in 37 minutes")
  assert.deepStrictEqual(header(night, en12), ["Fajr", "tomorrow at 7:07 AM", "7h37"])
  assert.deepStrictEqual(text(onTime, en12), ["Asr · 2:37 PM", "It's time to pray."])
  assert.deepStrictEqual(text(reminder, clocked(fr, "12h")), ["Asr dans 9 minutes", "Asr commence à 2:37 PM."])
  assert.strictEqual(Model.commandToday(afternoon, clocked(ar, "auto")),
    "الفجر 7:05 ص  الشروق 8:21 ص  الظهر 12:39 م  العصر 2:37 م  المغرب 4:57 م  العشاء 6:13 م")
  // With Omarchy in Turkish and the default settings: Turkish names, a
  // 24-hour clock, the rest in English until someone translates it.
  const turkish = Model.reader(tur, cfg)
  const beforeDhuhr = Model.buildDay(at(2026, 11, 30, 11, 27), cfg, loc)
  assert.strictEqual(Model.barText(beforeDhuhr, cfg, turkish), "Öğle 12:39 · 1h12")
  assert.strictEqual(Model.tooltipText(beforeDhuhr, turkish), "Öğle at 12:39, in 1 h 12 min")
  report("time format: auto from the format locale (en-US and ar-AE 12-hour, fr-FR and tr-TR 24-hour), "
    + "24h and 12h overrides, the locale's AM/PM markers, in every text that gives a time")
}
