.pragma library

// The country of a time zone, for the method suggested to a new user: the
// countries with a method of their own alone (Model's REGION_METHODS), by
// their ISO 3166 code.
//
// From the IANA time zone database: zone.tab, which gives each zone the
// country it is in, Kuwait's own included though the database now makes it
// Riyadh's; and, after each country's zones, the former names that
// timedatectl still lists (Omarchy's time zone menu offers them), from the
// file backward. Not the generic zones (WET, MST, HST), which are no
// country's. Taken from github.com/eggert/tz at 115529e (3 December 2026).
// An internal detail behind Model.

var ZONES = {
  AE: ["Asia/Dubai"],
  AF: ["Asia/Kabul"],
  BD: ["Asia/Dhaka", "Asia/Dacca"],
  CA: ["America/St_Johns", "America/Halifax", "America/Glace_Bay", "America/Moncton", "America/Goose_Bay",
    "America/Blanc-Sablon", "America/Toronto", "America/Iqaluit", "America/Atikokan", "America/Winnipeg",
    "America/Resolute", "America/Rankin_Inlet", "America/Regina", "America/Swift_Current", "America/Edmonton",
    "America/Cambridge_Bay", "America/Inuvik", "America/Vancouver", "America/Creston", "America/Dawson_Creek",
    "America/Fort_Nelson", "America/Whitehorse", "America/Dawson", "Canada/Atlantic", "Canada/Central",
    "Canada/Eastern", "Canada/Mountain", "Canada/Newfoundland", "Canada/Pacific", "Canada/Saskatchewan",
    "Canada/Yukon", "America/Montreal", "America/Nipigon", "America/Pangnirtung", "America/Rainy_River",
    "America/Thunder_Bay", "America/Yellowknife"],
  DZ: ["Africa/Algiers"],
  EG: ["Africa/Cairo", "Egypt"],
  FR: ["Europe/Paris"],
  ID: ["Asia/Jakarta", "Asia/Pontianak", "Asia/Makassar", "Asia/Jayapura", "Asia/Ujung_Pandang"],
  IN: ["Asia/Kolkata", "Asia/Calcutta"],
  IR: ["Asia/Tehran", "Iran"],
  JO: ["Asia/Amman"],
  KW: ["Asia/Kuwait"],
  MA: ["Africa/Casablanca"],
  MY: ["Asia/Kuala_Lumpur", "Asia/Kuching"],
  PK: ["Asia/Karachi"],
  PT: ["Europe/Lisbon", "Atlantic/Madeira", "Atlantic/Azores", "Portugal"],
  QA: ["Asia/Qatar"],
  RU: ["Europe/Kaliningrad", "Europe/Moscow", "Europe/Kirov", "Europe/Volgograd", "Europe/Astrakhan",
    "Europe/Saratov", "Europe/Ulyanovsk", "Europe/Samara", "Asia/Yekaterinburg", "Asia/Omsk",
    "Asia/Novosibirsk", "Asia/Barnaul", "Asia/Tomsk", "Asia/Novokuznetsk", "Asia/Krasnoyarsk", "Asia/Irkutsk",
    "Asia/Chita", "Asia/Yakutsk", "Asia/Khandyga", "Asia/Vladivostok", "Asia/Ust-Nera", "Asia/Magadan",
    "Asia/Sakhalin", "Asia/Srednekolymsk", "Asia/Kamchatka", "Asia/Anadyr", "W-SU"],
  SA: ["Asia/Riyadh"],
  SG: ["Asia/Singapore", "Singapore"],
  TN: ["Africa/Tunis"],
  TR: ["Europe/Istanbul", "Turkey", "Asia/Istanbul"],
  US: ["America/New_York", "America/Detroit", "America/Kentucky/Louisville", "America/Kentucky/Monticello",
    "America/Indiana/Indianapolis", "America/Indiana/Vincennes", "America/Indiana/Winamac",
    "America/Indiana/Marengo", "America/Indiana/Petersburg", "America/Indiana/Vevay", "America/Chicago",
    "America/Indiana/Tell_City", "America/Indiana/Knox", "America/Menominee", "America/North_Dakota/Center",
    "America/North_Dakota/New_Salem", "America/North_Dakota/Beulah", "America/Denver", "America/Boise",
    "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "America/Juneau", "America/Sitka",
    "America/Metlakatla", "America/Yakutat", "America/Nome", "America/Adak", "Pacific/Honolulu", "Navajo",
    "US/Alaska", "US/Aleutian", "US/Arizona", "US/Central", "US/East-Indiana", "US/Eastern", "US/Hawaii",
    "US/Indiana-Starke", "US/Michigan", "US/Mountain", "US/Pacific", "America/Indianapolis",
    "America/Knox_IN", "America/Louisville", "America/Atka", "America/Fort_Wayne", "America/Shiprock"]
}

// Each zone's country, from ZONES.
var COUNTRY_OF_ZONE = (function() {
  var countries = {}
  for (var country in ZONES)
    for (var i = 0; i < ZONES[country].length; i++) countries[ZONES[country][i]] = country
  return countries
})()

// The country of a time zone, "TR" for "Europe/Istanbul"; "" for a zone
// outside ZONES ("Europe/Berlin", "Etc/UTC").
function countryOf(zone) {
  return Object.prototype.hasOwnProperty.call(COUNTRY_OF_ZONE, zone) ? COUNTRY_OF_ZONE[zone] : ""
}

if (typeof module !== "undefined") {
  module.exports = { countryOf: countryOf }
}
