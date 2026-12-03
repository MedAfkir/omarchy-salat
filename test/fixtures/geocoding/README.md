# Recorded city-search answers

Answers of Open-Meteo's geocoding API, the city search's only service,
recorded once on 2026-12-03 and kept as they came, so that the tests
(`test/location.test.js`) read real answers without reaching the network.
Each was recorded with the query the plugin sends (`Model.searchCommand`):

```sh
curl --silent --max-time 10 \
  "https://geocoding-api.open-meteo.com/v1/search?name=<name>&count=10&language=<language>&format=json"
```

| File | name | language | What it is |
|---|---|---|---|
| `paris-en.json` | `Paris` | `en` | ten places, namesakes in France, the United States and Panama |
| `paris-fr.json` | `Paris` | `fr` | the same, named in French |
| `paris-ar.json` | `Paris` | `ar` | the same, named in Arabic |
| `singapore-en.json` | `Singapore` | `en` | places with no region |
| `none.json` | `Qzxvq` | `en` | no place found: no `results` at all |
| `error.json` | `Paris` | `en` | an error (HTTP 400), recorded with `count=1000`, out of the API's range |

To record them again, run the command above for each row; `error.json` with
`count=1000` in place of `count=10`. The places come from
[GeoNames](https://www.geonames.org/) (CC BY 4.0), through
[Open-Meteo](https://open-meteo.com/en/docs/geocoding-api).
