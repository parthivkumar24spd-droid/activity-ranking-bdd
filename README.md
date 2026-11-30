# Activity Ranking API – Spec-First BDD Suite

Gherkin scenarios + runnable Cucumber/TypeScript tests for the **Activity Ranking API**
(city name → ranked Skiing / Surfing / Outdoor Sightseeing / Indoor Sightseeing for the next 7 days).
No implementation exists yet, so **the suite is expected to be red** – it pins down the intended behaviour.

## Quick start

```bash
npm install
npm run test:dry     # passes: every Gherkin step is bound, nothing executed
npm run typecheck    # passes
npm test             # RED until the API exists (connection refused to API_BASE_URL)
npm run test:fast    # skips the slow (8s upstream timeout) scenario
```

Config (see `.env.example`): `API_BASE_URL` (default `http://localhost:3000`), `STUB_HOST`/`STUB_PORT` (default `127.0.0.1:4010`).
Reports land in `reports/` (HTML + JSON). CI (`.github/workflows/ci.yml`) requires typecheck + dry-run and runs the real suite as informational.

## Approach

* **Spec-first, black-box.** Tests talk HTTP only (`fetch`), so they work against any implementation language.
* **Features** are grouped by concern: `location-search.feature` (partial-name matching), `activity-rankings.feature`
  (shape, ranking logic, disambiguation, validation) and `resilience.feature` (upstream failure modes).
  Tags: `@contract`, `@validation`, `@resilience`, `@slow`.
* **Front-end UX drives the contract**: partial-name autocomplete, a `displayName` and region/country to tell the
  two Londons apart, a resolved `location` echoed back, a per-day `bestActivity`, a weather summary per day,
  human-readable `reasoning`, a suitability label next to the numeric score, and error codes a UI can switch on.

## How the Open-Meteo dependency is handled

The suite starts a **local Open-Meteo stub** (`features/support/openMeteoStub.ts`) before the run and resets it per scenario.
It mimics the real JSON shapes of the Geocoding (`/v1/search`), Forecast (`/v1/forecast`) and Marine (`/v1/marine`) APIs
(snake_case fields, `results` omitted when nothing matches) and supports failure injection: `error` (500),
`rate_limited` (429 + Retry-After), `malformed` (200 with wrong shape) and `slow` (8 s delay).
It records every upstream request, so tests also assert *how* the API calls Open-Meteo (coordinates, `forecast_days=7`, no calls on invalid input).

**Requirement on the implementation:** base URLs must be configurable and point at the stub when testing:

```
OPEN_METEO_GEOCODING_URL=http://127.0.0.1:4010/geocoding   # API appends /v1/search
OPEN_METEO_FORECAST_URL=http://127.0.0.1:4010/forecast     # API appends /v1/forecast
OPEN_METEO_MARINE_URL=http://127.0.0.1:4010/marine         # API appends /v1/marine
```

Weather is fixed through named profiles (`heavy_snow`, `light_snow`, `clear_warm`, `storm`, `big_surf`, `flat_sea`) and a
fixed forecast start date (`2030-01-15`), so results are deterministic and the API must mirror Open-Meteo's dates rather than "today".

## API contract assumed

### `GET /api/v1/locations?query=<text>`
`200` → `{ "query": "Lon", "results": [ { "id": 2643743, "name": "London", "admin1": "England", "country": "United Kingdom", "countryCode": "GB", "latitude": 51.5, "longitude": -0.12, "displayName": "London, England, United Kingdom" } ] }`
* Case-insensitive, trimmed, prefix match; most relevant first; max 10 results; no match → `200` with `results: []`.
* Query must be 2+ chars of letters/spaces/`-'.,` → otherwise `400 INVALID_QUERY` (no upstream call).

### `GET /api/v1/activity-rankings?city=<name>` or `?locationId=<id>`
`200` →
```json
{
  "location": { "id": 2643743, "name": "London", "admin1": "England", "country": "United Kingdom", "countryCode": "GB", "latitude": 51.5, "longitude": -0.12 },
  "warnings": [],
  "days": [
    {
      "date": "2030-01-15",
      "bestActivity": "Skiing",
      "weather": { "temperatureMaxC": -3, "temperatureMinC": -9, "precipitationMm": 12, "snowfallCm": 15, "windSpeedMaxKmh": 15, "waveHeightMaxM": null },
      "rankings": [
        { "rank": 1, "activity": "Skiing", "score": 92, "suitability": "excellent", "reasoning": ["High snowfall expected (15 cm)", "Cold enough for good snow (-3°C)"] }
      ]
    }
  ]
}
```
* Exactly 7 days (dates from Open-Meteo), each with all four activities, ranks 1–4 unique and ordered by score.
* `score` 0–100; `suitability`: excellent ≥75, good ≥50, fair ≥25, poor <25. `reasoning` is a non-empty array of short strings.
* `city` resolves to the **most relevant** geocoding match and the resolved `location` is returned; `locationId` (from the search endpoint) selects an exact place.
* Errors: `{ "error": { "code": "...", "message": "..." } }`

| Status | Code | When |
|---|---|---|
| 400 | `INVALID_QUERY` / `INVALID_REQUEST` | missing/blank/invalid input |
| 404 | `LOCATION_NOT_FOUND` | unknown city or locationId |
| 502 | `UPSTREAM_ERROR` / `UPSTREAM_INVALID_RESPONSE` | Open-Meteo 5xx / unparseable payload |
| 503 | `UPSTREAM_RATE_LIMITED` (+ `Retry-After`) | Open-Meteo 429 |
| 504 | `UPSTREAM_TIMEOUT` | upstream not answering (API gives up in < 7 s) |

Error messages must not leak upstream URLs/hosts.

## Behavioural assumptions about ranking
(The ticket doesn't define the algorithm; these are deliberately coarse so that many valid scoring models pass.)
* Heavy snow + sub-zero temperatures → Skiing is rank 1 and `excellent`; heavier snowfall scores higher than light.
* Clear and mild (22 °C) → Outdoor beats Indoor Sightseeing, reasoning mentions "Clear skies" and "22°C"; Skiing `poor`.
* Storm / heavy rain / strong wind → Indoor Sightseeing rank 1, Outdoor `poor`.
* Surfing depends on marine wave height: 2.5 m → good/excellent; 0.2 m → `poor`; no marine data (inland) → score 0 with an explanatory reason.
* Marine API outage degrades gracefully: `200`, Surfing score 0 (“unavailable”), `warnings` contains `MARINE_DATA_UNAVAILABLE`.
* Same input + same upstream data → identical output (deterministic).

## Omissions and trade-offs
* **Not executed here:** I authored this without running it against anything, so expect small fixes (typos, tool versions) on first `npm install && npm run test:dry`.
* No reference implementation – the red state is the deliverable. A thin reference server would be the next step to prove the suite can go green.
* Exact scores/weights are intentionally not pinned (relative ordering, bands and keywords only) to avoid over-specifying.
* Not covered: HTTP caching/rate limiting of our own API, auth, performance/load, i18n of reasoning text, units other than metric, locations in sea/polar edge cases, extreme upstream values (negative precipitation, nulls inside arrays), concurrency.
* Reasoning assertions use keyword matching, which is brittle if wording changes; keywords were chosen from the ticket's examples.
* The slow-upstream scenario takes ~8 s (`@slow`).

## AI usage
Drafted with Claude (Anthropic): contract design, scenarios, stub and step definitions – reviewed and edited by the author.
