#!/usr/bin/env node
// Records Aladhan's prayer times for the methods adhan-js does not define,
// the reference test/conformance.test.js compares Model with for them. Not a
// test: run once by hand, with the network, and commit what it writes
// (README.md says when it last was).
//
//   node test/fixtures/aladhan/record.js            every method
//   node test/fixtures/aladhan/record.js morocco    one method
//
// For each method and each of the twelve cities (test/cities.js), one
// request for the whole of 2026, in UTC, with the settings the conformance
// test gives Model: the standard Asr and the middle of the night at high
// latitudes. It keeps one date in three, as the comparison with adhan-js
// does, and the six times as Aladhan wrote them.

const fs = require("fs")
const path = require("path")
const CITIES = require("../../cities")

// Salat's method key, Aladhan's method id.
const ALADHAN_IDS = {
  gulf: 8,
  malaysia: 17,
  indonesia: 20,
  russia: 14,
  jordan: 23,
  portugal: 22,
  tunisia: 18,
  algeria: 19,
  morocco: 21,
  jafari: 0
}

const YEAR = 2026
const TIMES = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"]

function query(id, latitude, longitude) {
  return `https://api.aladhan.com/v1/calendar/${YEAR}?latitude=${latitude}&longitude=${longitude}`
    + `&method=${id}&school=0&latitudeAdjustmentMethod=1&midnightMode=0&timezonestring=UTC`
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function fetchYear(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url)
    if (response.ok) {
      const body = await response.json()
      if (body.code === 200) return body.data
    }
    if (attempt === 5) throw new Error(`${url}: HTTP ${response.status}`)
    await pause(5000 * attempt)
  }
}

// "05:48 (UTC)" → "05:48"
function clock(text) {
  const match = /^(\d\d:\d\d)/.exec(text)
  if (!match) throw new Error(`unexpected time "${text}"`)
  return match[1]
}

// "2026-01-01" for one date in three from 1 January.
function keptDates() {
  const dates = new Set()
  for (let offset = 0; offset < 365; offset += 3)
    dates.add(new Date(Date.UTC(YEAR, 0, 1 + offset)).toISOString().slice(0, 10))
  return dates
}

async function record(key, id) {
  const kept = keptDates()
  const fixture = { method: null, offset: null, query: query(id, "<latitude>", "<longitude>"),
    times: "fajr sunrise dhuhr asr maghrib isha, HH:MM in UTC", days: {} }
  for (const [city, [latitude, longitude]] of Object.entries(CITIES)) {
    const year = await fetchYear(query(id, latitude, longitude))
    const days = {}
    for (const month of Object.keys(year).sort((a, b) => a - b)) {
      for (const day of year[month]) {
        const [dd, mm, yyyy] = day.date.gregorian.date.split("-")
        const date = `${yyyy}-${mm}-${dd}`
        if (!kept.has(date)) continue
        days[date] = TIMES.map((time) => clock(day.timings[time])).join(" ")
        const meta = day.meta
        if (meta.timezone !== "UTC" || meta.latitudeAdjustmentMethod !== "MIDDLE_OF_THE_NIGHT"
          || meta.school !== "STANDARD" || meta.method.id !== id)
          throw new Error(`${key} ${city} ${date}: unexpected settings ${JSON.stringify(meta)}`)
        fixture.method = { id: meta.method.id, name: meta.method.name, params: meta.method.params }
        fixture.offset = meta.offset
      }
    }
    if (Object.keys(days).length !== kept.size) throw new Error(`${key} ${city}: ${Object.keys(days).length} dates`)
    fixture.days[city] = days
    console.log(`${key} ${city}`)
    await pause(1000)
  }
  fs.writeFileSync(path.join(__dirname, `${key}.json`), JSON.stringify(fixture, null, 2) + "\n")
}

async function main() {
  const keys = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(ALADHAN_IDS)
  for (const key of keys) {
    if (!(key in ALADHAN_IDS)) throw new Error(`unknown method ${key}`)
    await record(key, ALADHAN_IDS[key])
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
