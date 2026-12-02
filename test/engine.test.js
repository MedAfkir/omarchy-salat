// The engine (lib/PrayerTimes.js), tested directly for the astronomy it
// exposes beyond the prayer times, by the maintainer's choice: elsewhere the
// engine is only reached through Model.
//
// References:
// - the sun's altitude: JPL Horizons, the Sun seen from the place, apparent
//   elevation without refraction ("airless"), which is what the methods'
//   angles measure. Queried on 1 December 2026
//   (ssd.jpl.nasa.gov/api/horizons.api, COMMAND 10, CENTER coord@399,
//   QUANTITIES 4, APPARENT AIRLESS, TIME_TYPE UT).
// - the moon's phase: the U.S. Naval Observatory's phases of the Moon, below.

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

// The Moon's new and full moons of 2026, UT. Reference: the U.S. Naval
// Observatory's phases of the Moon, queried on 2 December 2026
// (aa.usno.navy.mil/api/moon/phases/year?year=2026).
const NEW_MOONS = [
  "2026-01-18T19:52Z", "2026-02-17T12:01Z", "2026-03-19T01:23Z", "2026-04-17T11:52Z",
  "2026-05-16T20:01Z", "2026-06-15T02:54Z", "2026-07-14T09:43Z", "2026-08-12T17:37Z",
  "2026-09-11T03:27Z", "2026-10-10T15:50Z", "2026-11-09T07:02Z", "2026-12-09T00:52Z"
]
const FULL_MOONS = [
  "2026-01-03T10:03Z", "2026-02-01T22:09Z", "2026-03-03T11:38Z", "2026-04-02T02:12Z",
  "2026-05-01T17:23Z", "2026-05-31T08:45Z", "2026-06-29T23:56Z", "2026-07-29T14:36Z",
  "2026-08-28T04:18Z", "2026-09-26T16:49Z", "2026-10-26T04:12Z", "2026-11-24T14:53Z",
  "2026-12-24T01:28Z"
]
// Its quarters, from the same table: [instant, first (true) or last quarter].
const QUARTERS = [
  ["2026-01-10T15:48Z", false], ["2026-01-26T04:47Z", true], ["2026-04-10T04:51Z", false],
  ["2026-04-24T02:32Z", true], ["2026-07-07T19:29Z", false], ["2026-07-21T11:05Z", true],
  ["2026-10-03T13:25Z", false], ["2026-10-18T16:12Z", true], ["2026-12-01T06:08Z", false],
  ["2026-12-17T05:42Z", true]
]

const HOUR = 3600000

module.exports = function run(report) {
  for (const [place, latitude, longitude, instant, expected] of SUN_ELEVATIONS) {
    const altitude = PrayerTimes.sunCourse(new Date(instant), latitude, longitude).altitude
    assert.ok(Math.abs(altitude - expected) <= 0.1,
      `${place} at ${instant}: ${altitude.toFixed(3)}°, expected ${expected}°`)
  }
  report(`sun altitude: ${SUN_ELEVATIONS.length} instants and places within 0.1° of JPL Horizons`)

  // ---- the Moon's phase: new and full moons within half a day. Its age, a
  // fraction of the lunation (0 new, 0.5 full), passes the event's between
  // half a day before the published instant and half a day after it, and it
  // turns from waning to waxing at a new moon, from waxing to waning at a
  // full moon.
  const phaseAt = (ms) => PrayerTimes.moonPhase(new Date(ms))
  // How far the age stands past an event's, in lunations: negative before it.
  const past = (ms, age) => (phaseAt(ms).age - age + 1.5) % 1 - 0.5
  let worst = 0
  for (const [what, instants, age] of [["new moon", NEW_MOONS, 0], ["full moon", FULL_MOONS, 0.5]]) {
    for (const instant of instants) {
      const published = Date.parse(instant)
      const before = published - 12 * HOUR
      const after = published + 12 * HOUR
      assert.ok(past(before, age) < 0 && past(after, age) > 0,
        `${what} of ${instant}: age ${phaseAt(before).age.toFixed(4)} half a day before, ${phaseAt(after).age.toFixed(4)} after`)
      assert.strictEqual(phaseAt(before).waxing, age === 0.5, `${what} of ${instant}: half a day before`)
      assert.strictEqual(phaseAt(after).waxing, age === 0, `${what} of ${instant}: half a day after`)
      // When the engine has it, to the minute, for the report.
      let lo = before
      let hi = after
      while (hi - lo > 60000) {
        const mid = (lo + hi) / 2
        if (past(mid, age) < 0) lo = mid
        else hi = mid
      }
      worst = Math.max(worst, Math.abs(lo - published))
    }
  }
  report(`moon phase: ${NEW_MOONS.length} new moons and ${FULL_MOONS.length} full moons of 2026 within half a day `
    + `of the USNO's (${Math.round(worst / 60000)} min at most)`)

  // At the quarters, half the disc is lit: the right half while it waxes, as
  // seen from the north, the left half while it wanes.
  for (const [instant, first] of QUARTERS) {
    const phase = PrayerTimes.moonPhase(new Date(instant))
    assert.ok(Math.abs(phase.illuminated - 0.5) <= 0.01,
      `${first ? "first" : "last"} quarter of ${instant}: ${phase.illuminated.toFixed(4)} lit`)
    assert.strictEqual(phase.waxing, first, `${instant}: waxing at the first quarter, waning at the last`)
  }
  report(`moon phase: half the disc lit at ${QUARTERS.length} quarters of 2026, within a hundredth`)
}
