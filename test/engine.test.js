// The engine (lib/PrayerTimes.js), tested directly for the astronomy it
// exposes beyond the prayer times, by the maintainer's choice: elsewhere the
// engine is only reached through Model.
//
// Reference: JPL Horizons, the Sun seen from the place, apparent elevation
// without refraction ("airless"), which is what the methods' angles measure.
// Queried on 1 December 2026 (ssd.jpl.nasa.gov/api/horizons.api, COMMAND 10,
// CENTER coord@399, QUANTITIES 4, APPARENT AIRLESS, TIME_TYPE UT).

const assert = require("assert")
const { load } = require("./qmljs")

const PrayerTimes = load("lib/PrayerTimes.js")

// Place, latitude, longitude, instant (UT), the Sun's elevation in degrees.
const SUN_ELEVATIONS = [
  ["Paris, afternoon", 48.8566, 2.3522, "2026-11-30T13:00:00Z", 17.1809],
  ["Paris, before dawn", 48.8566, 2.3522, "2026-11-30T05:30:00Z", -17.5865],
  ["Paris, midnight", 48.8566, 2.3522, "2026-11-30T23:00:00Z", -61.7918],
  ["Paris, solstice noon", 48.8566, 2.3522, "2026-06-21T11:50:00Z", 64.5758],
  ["Mecca, equinox noon", 21.4225, 39.8262, "2026-03-20T09:30:00Z", 68.4852],
  ["Jakarta, morning", -6.2088, 106.8456, "2026-12-21T23:00:00Z", 4.5388],
  ["Montreal, dusk", 45.5019, -73.5674, "2026-01-15T22:00:00Z", -4.3420],
  ["Oslo, summer night", 59.9139, 10.7522, "2026-06-21T23:00:00Z", -6.5616]
]

module.exports = function run(report) {
  for (const [place, latitude, longitude, instant, expected] of SUN_ELEVATIONS) {
    const altitude = PrayerTimes.sunCourse(new Date(instant), latitude, longitude).altitude
    assert.ok(Math.abs(altitude - expected) <= 0.1,
      `${place} at ${instant}: ${altitude.toFixed(3)}°, expected ${expected}°`)
  }
  report(`sun altitude: ${SUN_ELEVATIONS.length} instants and places within 0.1° of JPL Horizons`)
}
