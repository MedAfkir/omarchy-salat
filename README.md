# Salat: prayer times in the Omarchy bar

[![Tests](https://github.com/MedAfkir/omarchy-salat/actions/workflows/test.yml/badge.svg)](https://github.com/MedAfkir/omarchy-salat/actions/workflows/test.yml)

[Version française](README.fr.md)

A plugin for [Omarchy 4](https://omarchy.org) that shows the next prayer in
the bar, the whole day on click, and notifies you when each prayer begins.
Times are computed on your computer, offline. The interface speaks the
language chosen in Omarchy: English, French or Arabic (right-to-left), and
English for the other languages until someone translates it. Prayer names
also come in Turkish, Indonesian, Malay, Urdu, Persian, Bengali, Uzbek,
Swahili, Russian and German.

```
 Asr 15:42 · 1h12
```

## What the plugin does

- **In the bar**: the next prayer, its time and the time remaining
  (`Asr 15:42 · 1h12`). During the first ten minutes of a prayer, the bar
  shows `Asr · now`. The text takes the theme's alert color
  during those ten minutes and during the five minutes before a prayer.
- **On click**: a panel with the day's six times (Fajr, Sunrise, Dhuhr, Asr,
  Maghrib, Isha), the next prayer highlighted, the Gregorian and Hijri dates,
  the location and the calculation method. Its header is a window on the sky: night, dawn, day or
  dusk, from the sun's real altitude, shown in degrees in a corner. By day the
  sun stands where it is in its course, and sinks behind the ground as it sets.
  At night the moon crosses the window with its real phase, and stars come out
  as the sky darkens.
- **The Hijri date**: from the official Umm al-Qura calendar of Saudi Arabia
  (1924 to 2077), and from the tabular Islamic calendar outside it. If your
  country starts its months a day or two before or after Umm al-Qura, shift
  the date by up to two days either way. Month names come in your language.
- **Jumu'a on Fridays**: on Fridays, Dhuhr is shown as Jumu'a in the bar, the
  panel, the notifications and the command line, in your language. If your
  mosque holds it at a fixed time, set that time: it replaces Friday's Dhuhr,
  and only Friday's.
- **Settings in the panel**: the gear at the bottom of the panel (or Enter,
  or `S`) opens its settings view: the location (Omarchy's weather
  location, a city searched for by name, or coordinates); the calculation
  method, custom angles
  (Fajr, and Isha by its angle or a fixed number of minutes after Maghrib),
  the Asr school and the high-latitude rule; a table of the day's times, each
  with its shift in minutes to match your mosque; a fixed Jumu'a time; what
  the bar shows, the prayer names and the clock; the Hijri date's
  adjustment; the notifications. A change
  shows in the bar, the panel and the next notifications at once; a value
  out of range is refused with an explanation.
- **Notifications**: a notification when each prayer begins and, if you turn
  it on, a reminder a few minutes before; you choose which prayers notify,
  Sunrise included. Do Not Disturb is respected: a held-back notification
  stays in the history.
- **Offline and private**: the times are computed on your computer. The only
  network access is the city search, and only while you type a city's name
  in the settings view: what you type goes to Open-Meteo, nothing else, and
  never in the background. The location comes from your settings or from
  Omarchy's weather location, never from IP geolocation.
- **Calculation methods**: 23 authorities, Muslims of France at 12°, Muslim
  World League, ISNA, Egypt, Karachi, Umm al-Qura, Gulf
  region, Kuwait, Qatar, Dubai, Singapore (MUIS), Malaysia (JAKIM),
  Indonesia (Kemenag), Diyanet, Russia, Jordan, Lisbon, Tunisia, Algeria,
  Morocco, the Moonsighting Committee (seasonal Fajr and Isha, after the
  general, red or white twilight), Tehran and Jafari, or custom angles.
  Shafi'i or Hanafi Asr. A per-prayer offset in minutes lets you match your
  mosque's timetable.
- **The method of your region**: on first launch, the panel suggests the
  method usually followed in the country of your computer's time zone
  (Diyanet in Turkey, Kemenag in Indonesia, ISNA in the United States, the
  Muslim World League where no method is known). The time zone is read on
  your computer, from the one set in Omarchy's menu; nothing is sent. Confirm applies it; Choose another opens the
  method in the settings view. Until you choose, the times follow the
  Muslim World League. Nothing is decided for you, and once chosen, the
  suggestion does not come back.
- **Several monitors, suspend**: a single notification even with several
  monitors, and no burst of notifications on wake-up.
- **Your language**: the bar, the panel, the notifications and the command
  line follow Omarchy's language and switch with it, without a restart. In
  Arabic, the panel reads right-to-left. Numbers are written the way Omarchy's
  clock writes them. Prayer names read in your language's words (`Öğle`,
  `Dzuhur`), in Arabic script, or in the international transliteration
  (`Dhuhr`), whatever the language. Times are on a 12-hour or 24-hour
  clock, as your Omarchy region writes them (`2:37 PM` in American
  English, `14:37` in French), or as you choose.

## Requirements

Omarchy 4 (the "Quattro" shell). The plugin has no dependencies to install.

## Installation

### From GitHub

```bash
omarchy plugin add https://github.com/MedAfkir/omarchy-salat.git --enable
```

### By hand (to test a local copy)

The installation folder must carry the plugin id (`io.github.medafkir.salat`).
From the project folder, copy only the plugin files (`node_modules/` and
`test/` are only for the tests):

```bash
dest=~/.config/omarchy/plugins/io.github.medafkir.salat
mkdir -p "$dest"
cp -r manifest.json Service.qml BarWidget.qml Panel.qml Language.qml lib i18n LICENSE README.md README.fr.md config.example.json "$dest/"
omarchy plugin validate "$dest"
omarchy-shell shell rescanPlugins
omarchy plugin enable io.github.medafkir.salat
```

The widget sits to the right of the clock. To move it:
`omarchy bar move io.github.medafkir.salat --section right`.

### Upgrading from v0.1

Version 0.1 used the provisional id `salat.horaires`. Remove it, then add the
current version:

```bash
omarchy plugin remove salat.horaires
omarchy plugin add https://github.com/MedAfkir/omarchy-salat.git --enable
```

If `omarchy plugin remove` does not find it, delete
`~/.config/omarchy/plugins/salat.horaires` and run
`omarchy-shell shell rescanPlugins`.

Your settings (`~/.config/salat/config.json`) and the record of notifications
already sent are kept: they do not depend on the plugin id. The method in
your settings counts as chosen: the panel suggests no other. If a keyboard
shortcut runs `omarchy-shell salat.horaires toggle`, change it to
`omarchy-shell io.github.medafkir.salat toggle`.

## Setting the location

In the panel's settings view (the gear), the Location section offers three
sources, as chips:

1. **Weather**: Omarchy's weather location, shared with the weather widget,
   the default. Set it from Omarchy's weather panel, or:

   ```bash
   omarchy-weather-location --set "Paris" 48.8566,2.3522
   ```

2. **Search**: type your city's name (two letters at least); the places
   found are listed with their region and country, in Omarchy's language, so
   that namesakes can be told apart. Pick one with the mouse, or with the up
   and down arrows and Enter: its name and coordinates are saved. The search
   asks [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) (free, no
   key) for what you type, and nothing else; it is the plugin's only network
   access. Offline, it says so.

3. **Coordinates**: type your latitude and longitude, in degrees (south and
   west negative), as your language writes numbers.

A city found or coordinates typed take priority over the weather location.
Under the chips, the view shows the location in use and where it comes from.
Coordinates can also be written by hand in `location` in
`~/.config/salat/config.json` (see below).

Without a location, the bar shows `Salat` and the panel explains what to do.

## Settings

The file `~/.config/salat/config.json` is created on first run. Changes apply
immediately, without a restart. A complete example is in
[`config.example.json`](config.example.json). A missing or invalid value falls
back to its default.

Every setting can also be changed in the panel's settings view, which
writes this file for you; an edit by hand shows in the view. The view has
seven sections:

- Location: where it comes from (Omarchy's weather location, a city searched
  for, or coordinates), and under it the location in use (see
  [Setting the location](#setting-the-location)).
- Calculation: the method, its angles, the Asr school, the high-latitude
  rule.
- Prayers: a table of the day's times, Sunrise included, each with its shift
  (− / +, a minute at a time) and the time it gives, so a shift shows where
  it is set.
- Jumu'a: a fixed time instead of Dhuhr's, for Fridays; while it is on, the
  time, typed as your clock writes it (`13:30`, `1:30 PM`) or moved five
  minutes at a time.
- Display: what the bar shows, the prayer names and the clock.
- Hijri date: its shift, -2 to +2 days, as five chips, and under them the
  date it gives today.
- Notifications, their switch in the section's header. Off, the section says
  so and shows nothing else. On: the times that notify, a chip each; the
  reminder, none or 5, 10, 15 or 30 minutes before each prayer (a reminder
  set by hand in the file shows as one more chip); and when it comes for the
  next prayer.

`omarchy-shell salat test` sends a test notification: the next prayer's
announcement, in your language, saying it is a test. It is sent even when
notifications are off, but Do Not Disturb still holds it back.

In the settings view, from the keyboard: `j`/`k` or the up and down arrows
move between the fields, `h`/`l` or the left and right arrows change the value
(the next option, half a degree, a minute, five minutes for Jumu'a's time;
toward the switch's knob when on turns a switch on, the other way off) or
walk the chips of the times that notify, Enter or Space types a number or a
time, opens a list or the city search, takes the next option, turns a
switch over or toggles the chip under the cursor (typing a digit starts
the number or the time too), Escape goes back to the day, and Tab moves to the neighbouring panel. In a right-to-left language the view is mirrored, and
`h`/`l` with it: `h` steps toward + (on the left there). In the city
search, the up and down arrows walk the places found, Enter picks one, and
Escape or Tab gives the keys back to the view.

| Key | Values | Default | Purpose |
|---|---|---|---|
| `location` | `{ "source", "name", "latitude", "longitude" }`; `source`: `omarchy`, `search`, `coordinates` | `omarchy`, empty | Your location: Omarchy's weather location, a city found by the search, or coordinates typed. Complete coordinates are used whatever the source; without them, Omarchy's weather location |
| `method` | `france12`, `mwl`, `isna`, `egypt`, `karachi`, `ummalqura`, `gulf`, `kuwait`, `qatar`, `dubai`, `singapore`, `malaysia`, `indonesia`, `turkey`, `russia`, `jordan`, `portugal`, `tunisia`, `algeria`, `morocco`, `moonsighting`, `tehran`, `jafari`, `custom` | `mwl` | Calculation method |
| `methodConfirmed` | `true`, `false` | `false` | Whether you chose the method; while `false`, the panel suggests the one of your time zone's country. A file without it that names a method, such as v0.1's, counts as chosen, and so does any method other than `mwl` |
| `custom` | `{ "fajrAngle", "ishaAngle", "ishaInterval" }` | 12°, 12°, 0 | Angles used when `method` is `custom`; `ishaInterval` (minutes after Maghrib) replaces the Isha angle when greater than 0 |
| `asr` | `shafi`, `hanafi` | `shafi` | Asr calculation |
| `highLatitudeRule` | `middleOfTheNight`, `seventhOfTheNight`, `twilightAngle` | `middleOfTheNight` | Safety bound when dawn never "begins" (summer, high latitudes); `moonsighting` has its own seasonal bounds instead |
| `shafaq` | `general`, `ahmer`, `abyad` | `general` | With `moonsighting`, the twilight that ends at Isha: general, red (Shafi'i, Maliki, Hanbali) or white (Hanafi) |
| `offsets` | minutes per prayer, from -60 to 60 | 0 | Manual offset, for example `"isha": 5` |
| `display` | `both`, `time`, `countdown` | `both` | `Asr 15:42 · 1h12`, `Asr 15:42` or `Asr in 1h12` |
| `prayerNames` | `local`, `arabic`, `transliteration` | `local` | Prayer names in your language's words, in Arabic script, or as Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha, Jumu'a, whatever the language |
| `timeFormat` | `auto`, `24h`, `12h` | `auto` | `auto` follows your Omarchy region (`2:37 PM` in American English, `14:37` in French); 12-hour times use the region's AM/PM markers |
| `includeSunrise` | `true`, `false` | `true` | Show sunrise (the end of Fajr time) as the next event |
| `nowMinutes` | 0 to 60 | 10 | How long `Asr · now` is shown |
| `hijriAdjustment` | -2 to 2 | 0 | Days added to the Umm al-Qura date, to match your country's moon sighting |
| `jumua` | `{ "fixed", "time" }` | `false`, `"13:30"` | When `fixed` is `true`, Jumu'a on Fridays at `time` (24-hour `HH:MM`) instead of the computed Dhuhr |
| `notifications.enabled` | `true`, `false` | `true` | Turn notifications on |
| `notifications.reminderMinutes` | 0 to 120 | 0 | Reminder before each prayer (0 = no reminder) |
| `notifications.prayers` | `true`/`false` per prayer | all but `sunrise` | Prayers that notify |

### Which method should I choose?

Your mosque's. The method the panel suggests on first launch is the one
usually followed in your region, a good start. In France, many mosques use
**Muslims of France (12°)**, others the **Muslim World League (18° / 17°)**
or their own settings. If your
times differ from your mosque's by a few minutes, correct them with the
shifts in the settings view's Prayers table (`offsets` in the file).

## Commands

```bash
omarchy-shell salat next                        # next prayer
omarchy-shell salat today                       # today's times
omarchy-shell salat test                        # test notification
omarchy-shell salat reload                      # re-read the settings
omarchy-shell io.github.medafkir.salat toggle     # open or close the panel
omarchy-shell io.github.medafkir.salat settings   # open the panel's settings
```

The last two commands can be bound to keyboard shortcuts.

With the mouse: a left click opens the panel, a middle click re-reads the
settings.

## Testing on an Omarchy machine

1. Validate the manifest:
   `omarchy plugin validate ~/.config/omarchy/plugins/io.github.medafkir.salat`
2. Check the QML:

   ```bash
   cd ~/.config/omarchy/plugins/io.github.medafkir.salat
   qmllint -I "$OMARCHY_PATH/shell" BarWidget.qml Panel.qml Service.qml Language.qml
   ```

3. Read the shell log:
   `qs log -p "$OMARCHY_PATH/shell" --tail 100 | grep -i salat`
4. Compare `omarchy-shell salat today` with your mosque's timetable.
5. Send a test notification: `omarchy-shell salat test`.
6. Click the widget: the panel opens; Escape closes it.
7. Change Omarchy's language (Setup > Region > Language; Setup > Language
   before Omarchy 4 releases of late November 2026) to French, then
   Arabic: within seconds the bar, the tooltip and the panel follow, without
   restarting the shell, and in Arabic the panel reads right-to-left.
8. Change Omarchy's language to Turkish: the bar reads like
   `Öğle 13:05 · 1h12`. In English it gives times as `1:05 PM`.
9. In the settings view's Display section, set the prayer names to Arabic,
   then Transliteration, and the time format to 12-hour, then 24-hour: the
   bar, the panel and `omarchy-shell salat today` follow at once. Set the
   bar to show the time alone, then the countdown alone. Turn off the count
   down to Sunrise between Fajr and Sunrise: the bar counts down to Dhuhr.
   Set "Now" in the bar to 0 just after a prayer begins: the bar shows the
   next prayer at once.
10. Run `omarchy-shell io.github.medafkir.salat settings`: the panel opens on
    its settings. With the keyboard alone, change the method, choose Custom
    and type angles, time Isha by minutes, switch the Asr school and the
    high-latitude rule, and shift a time in the Prayers table with `h`/`l`,
    then with − and + at the mouse: the time on its row moves at once, in
    the accent colour while shifted, and the bar, the day view (Escape) and
    `omarchy-shell salat today` follow within seconds, and
    `~/.config/salat/config.json` holds the change. Type `45` as an angle:
    it is refused with an explanation and the file is untouched. Edit the
    file by hand while the view is open: the view shows the edit. After
    choosing Custom from the list, and after leaving it, the keys still move
    the cursor. Hold `l` on a shift: it climbs to 60 without stuttering, and
    the file ends with 60. Tab moves to the neighbouring panel.
11. In the Notifications section, turn notifications off with the switch in
    the section's header (the mouse, then `j`/`k` to it and Enter): the
    section shows its header and "Notifications are off." alone; turn them
    on: the rest comes back. Walk the chips with `h`/`l`, turn Sunrise's on
    with Enter or Space, and pick a reminder a few minutes longer than the
    time left before the next prayer: the line under the reminders says when
    it comes, and it comes within seconds. Set
    `notifications.reminderMinutes` to 20 in `~/.config/salat/config.json`
    by hand: 20 shows as one more chip. Turn the next prayer's chip off, then
    notifications altogether: it sends nothing. The file holds each change;
    set `includeSunrise` to `false` there by hand while the view is open: its
    switch turns off. In French and in Arabic, the same, the view mirrored in
    Arabic, `h`/`l` with it. `omarchy-shell salat test` sends a notification
    in the current language, saying it is a test; with the prayer names set
    to Arabic it names the prayer in Arabic.
12. On a Friday morning, the bar, the tooltip, the panel's header and list and
    `omarchy-shell salat today` say Jumu'a where they said Dhuhr the day
    before, in French and Arabic too, and in each prayer-name style. In the
    settings view's Jumu'a section, turn the fixed time on: its time shows,
    on your clock; type `13:15` (or `1:15 PM`), step it with `h`/`l`: the
    bar and the day's list take it at once, and Jumu'a is announced at that
    time, not at the computed Dhuhr. Type `25:00`: it is refused with an
    explanation. The Prayers table's Dhuhr row still shows Dhuhr as its
    shift moves it. Turn the fixed time off: the computed time comes back,
    and the time stays in the file for next time.
13. The panel's footer shows the Hijri date under the Gregorian one, the
    same day as Saudi Arabia's Umm al-Qura calendar, with the month in your
    language: in French, then Arabic, then Turkish. In the settings
    view's Hijri date section, pick +1 then -2 with the mouse, then with
    `h`/`l`: the line under the chips and the footer move by as many days
    at once, and `hijriAdjustment` in the file follows. Leave the panel open
    across midnight: both dates turn within seconds.
14. In a terminal, watch for the city search's requests:
    `while sleep 0.2; do pgrep -af 'geocoding-api.*count=10'; done`.
    Restart the shell, wait for a few ticks, open the panel and its settings
    view: nothing shows. In the Location section, with Weather chosen, the
    line under the chips names Omarchy's weather location. Choose Search and
    type `P`: still nothing, and a hint says what will be sent. Type
    `Paris`: one request shows, "Searching…", then the places named Paris
    with their region and country. Pick Paris, Texas with the arrows and
    Enter: the bar's times move at once, the line under the chips says
    "In use: Paris · 33.661, -95.556", and `location` in the file holds it.
    Turn the network off (`nmcli networking off`) and search again: the
    view says the search cannot be reached, and nothing else changes; turn
    it back on. Choose Coordinates, type a latitude and a longitude: the
    times follow; type `91`: it is refused with an explanation. Choose
    Weather: Omarchy's weather location is in use again. In French and in
    Arabic, the places are named in that language, the view mirrored in
    Arabic.
15. Move `~/.config/salat/config.json` aside (`mv` it to `/tmp`) and run
    `omarchy-shell salat reload`: the file comes back with
    `"method": "mwl"` and `"methodConfirmed": false`. With the time zone
    Europe/Paris, the day view suggests Muslims of France in every
    language, says the times use the Muslim World League until you
    confirm, and the footer shows the Muslim World League. Set the time
    zone to Europe/Istanbul from Omarchy's menu (or
    `sudo timedatectl set-timezone Europe/Istanbul`), close and reopen the
    panel: it suggests Diyanet; to Europe/Berlin: the Muslim World League,
    no method being known for the region. Walk the two buttons with
    `h`/`l` and press Enter on Choose another: the settings view opens with
    the cursor on the method. Escape, then click Confirm: the suggestion is
    gone, the footer and the bar follow the method, and the file holds it
    with `"methodConfirmed": true`; restart the shell, change the time zone
    again: it does not come back. Do it again in French and in Arabic, the
    buttons mirrored, and once more choosing the Muslim World League from
    the method list: that counts as chosen too. Put your time zone and your
    own file back: a v0.1 file, or one with a method and no
    `methodConfirmed`, shows no suggestion.

## Translations

Every text comes from a catalog in `i18n/`, one flat JSON file per Omarchy
language code (`en.json`, `fr.json`, `ar.json`; the codes are those of
`$OMARCHY_PATH/default/i18n/locales.json`). English is the source and the
fallback: a key missing from a catalog reads in English. Two texts do not
come from the catalogs: the transliterated prayer names (`prayerNames` set
to `transliteration`), the same in every language, and the AM/PM markers,
which are those of your Omarchy region.

To add a language, copy `i18n/en.json` to `i18n/<code>.json` and translate the
values. Keep the placeholders (`%1`, `%2` …) and move them where your
language needs them. An entry that counts something holds one form per CLDR
plural category of your language (`one`, `few`, `many`, `other` …). You may
leave keys out; `npm test` tells you about any key English lacks or any
placeholder that differs.

Prayer names (the `prayer.*` keys, long and short, Jumu'a included) and the
Hijri months' names (`hijri.month.1` to `hijri.month.12`) are the one part
every catalog has: a catalog may hold them alone, like those of Turkish,
Indonesian, Malay, Urdu, Persian, Bengali, Uzbek, Swahili, Russian and
German, and the rest of the interface reads in English.

## Development

The engine (`lib/PrayerTimes.js`), the Hijri calendar (`lib/Hijri.js`) and
the model (`lib/Model.js`) are plain JavaScript, tested under node 18 or
newer:

```bash
npm install   # installs adhan-js, the tests' reference
npm test
```

The suite runs on every push and pull request (GitHub Actions). The tests go
through Model, the single interface the shell uses, except for the astronomy
behind the panel's sky, which the engine's own test checks: the sun's
altitude against [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) within a
tenth of a degree, and the moon's phase against the U.S. Naval Observatory's
new and full moons within half a day. For every method, the day
of prayers Model returns is compared with
[adhan-js](https://github.com/batoulapps/adhan-js) for 12 cities, one date in
three of 2026: at most one minute apart, and more than 96 % of times identical
to the minute. The methods adhan-js does not define are compared in the same
way with [Aladhan](https://aladhan.com/prayer-times-api)'s times, recorded
once and kept in `test/fixtures/aladhan` so that the tests make no network
request: more than 92 % identical to the minute, as many as adhan-js itself
gets against Aladhan. The one exception: summer nights when the sun dips
barely below the Fajr or Isha angle, or not that far (Lille at 17°, Oslo at
18°, for example). The time becomes very sensitive there and the libraries
diverge; these cases are measured and bounded in the test. Aladhan's Asr
depends on the hour its server answers, so Asr is checked against adhan-js
alone. The Hijri date is checked against the starts of Ramadan, the Eids and
the new year Saudi Arabia announced from 1445 to 1448, and day by day against
node's own calendars (ICU): its Umm al-Qura calendar from 1420 to 1450 AH,
where it matches the official one, and its tabular calendar for the quarter
century on either side of the table.

```
manifest.json        plugin declaration (service + bar widget)
Service.qml          notifications, a single instance per session
BarWidget.qml        bar text, one copy per monitor; writes the settings changed in the panel
Panel.qml            day panel and its settings view; runs the city search, the only network access
Language.qml         Omarchy's language, as Model's texts take it
i18n/                translation catalogs, one per language
lib/Model.js         settings, location, day of prayers, sky, texts, city search's command and answers,
                     notification decisions
lib/PrayerTimes.js   astronomical engine, internal to Model
lib/Hijri.js         Hijri calendar (Umm al-Qura table, tabular outside), internal to Model
lib/TimeZones.js     the country of a time zone, for the suggested method, internal to Model
test/                node tests
```

## Known limitations

- No adhan audio for now.
- No import of a mosque's timetable: Mawaqit has no public API. Per-prayer
  offsets get you close.
- If the sun does not rise or set (polar regions), no times are shown.
- The Grand Mosque of Paris does not publish its calculation angles: start
  from a close method and adjust with `offsets`.
- The suggested method follows your computer's time zone, not your
  language: Omarchy ties its region to the language (American English for
  every English speaker), which says nothing of where you live. A time zone
  set to UTC, or to a country without a method of its own, suggests the
  Muslim World League.

## License and credits

MIT license. Sun position from the U.S. Naval Observatory's approximate solar
coordinates; the moon's phase from the largest terms of Jean Meeus's
*Astronomical Algorithms* (chapter 47). The calculation rules (methods, Asr, high latitudes, rounding)
follow [adhan-js](https://github.com/batoulapps/adhan-js) (MIT), which is only
used by the tests and is not shipped with the plugin; the methods it does not
define follow [Aladhan](https://aladhan.com/)'s published method list. The Umm al-Qura month
starts come from [hijridate](https://github.com/dralshehri/hijridate) (MIT),
which checked them against the Umm al-Qura newspaper's archives and the
calendar of King Abdulaziz City for Science and Technology; the tabular
calendar's arithmetic is that of Reingold and Dershowitz's *Calendrical
Calculations*.

The architecture draws on
[omarchy-salah-reminder](https://github.com/sifenfisaha/omarchy-salah-reminder)
(MIT): a single service for notifications, a widget that re-reads the settings
itself, a grace window after suspend. The bar integration (panel, IPC,
resynchronisation) follows the code of Omarchy's built-in clock.

Other prayer-time plugins exist for Omarchy, notably
[omaprayers](https://github.com/salemsayed/omaprayers). Salat differs by
computing everything offline, reaching the network only for a city search
you type, and needing no dependencies.
