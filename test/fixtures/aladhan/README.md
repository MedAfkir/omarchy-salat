# Recorded Aladhan times

Prayer times computed by [Aladhan](https://aladhan.com/prayer-times-api)
for the ten methods adhan-js does not define, the reference
`test/conformance.test.js` compares Model with for them, so that the suite
makes no network request. Recorded once on 2026-12-04 by `record.js`, in
this folder, which makes for each method and each of the twelve cities of
`test/cities.js` one request for the whole of 2026:

```sh
curl --silent "https://api.aladhan.com/v1/calendar/2026?latitude=<latitude>&longitude=<longitude>&method=<id>&school=0&latitudeAdjustmentMethod=1&midnightMode=0&timezonestring=UTC"
```

that is, the standard Asr, the middle of the night at high latitudes (the
settings the test gives Model) and times in UTC. It keeps one date in three,
from 1 January, as the comparison with adhan-js does, and Fajr, Sunrise,
Dhuhr, Asr, Maghrib and Isha as Aladhan wrote them, `HH:MM` on a 24-hour
clock, rounded to the nearest minute. Each file also keeps the method's
parameters (`method.params`) and the minutes Aladhan adds to each time by
default (`offset`), as its answers gave them.

| File | Aladhan method | Parameters | Added by default |
|---|---|---|---|
| `gulf.json` | 8, Gulf Region | Fajr 19.5°, Isha 90 min | |
| `malaysia.json` | 17, JAKIM | Fajr 20°, Isha 18° | |
| `indonesia.json` | 20, Kemenag | Fajr 20°, Isha 18° | |
| `russia.json` | 14, Spiritual Administration of Muslims of Russia | Fajr 16°, Isha 15° | |
| `jordan.json` | 23, Ministry of Awqaf, Jordan | Fajr 18°, Maghrib 5 min, Isha 18° | |
| `portugal.json` | 22, Comunidade Islamica de Lisboa | Fajr 18°, Maghrib 3 min, Isha 77 min | Dhuhr 5 min |
| `tunisia.json` | 18, Tunisia | Fajr 18°, Isha 18° | |
| `algeria.json` | 19, Algeria | Fajr 18°, Isha 17° | |
| `morocco.json` | 21, Morocco | Fajr 19°, Isha 17° | Dhuhr 5 min, Maghrib 5 min |
| `jafari.json` | 0, Shia Ithna-Ashari, Leva Institute, Qum | Fajr 16°, Isha 14°, Maghrib 4° | |

Maghrib in minutes comes after sunset, Isha in minutes after Maghrib.

Aladhan's Asr is recorded but not compared: Aladhan takes the noon shadow's
declination at the hour its server answers (`asrTime` in its
`PrayerTimes.php` reads the server's clock), so its Asr moves with the hour
of the request, by up to four minutes in these cities. The test compares
Asr with adhan-js instead, which does not depend on the method.

To record them again, `node test/fixtures/aladhan/record.js`, or with
method keys to record only those (`node test/fixtures/aladhan/record.js
morocco`), then update the date above. Aladhan's method list is at
<https://api.aladhan.com/v1/methods>.
