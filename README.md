# 🌫️ SmogLysis

An air quality data warehouse for Pakistani cities. It combines pollution, weather and fire hotspot data in a MySQL star schema to study smog.

## What’s inside

- **Python extraction** from OpenAQ, Open-Meteo and NASA FIRMS, with retries and local caching
- **SQL pipeline**: staging, cleaning, dimensions, facts, views and OLAP queries
- **9 cities**: Islamabad, Rawalpindi, Lahore, Faisalabad, Karachi, Peshawar, Multan, Gujranwala and Quetta

## Data (January 2021 to November 2026)

| Dataset | Source | Rows extracted |
|---|---|---|
| Hourly air quality | OpenAQ | 1,832,222 |
| Hourly weather | Open-Meteo | 466,560 |
| Fire hotspots (to 2 Nov 2026) | NASA FIRMS | 628,198 |

## Questions the views answer

- How does PM2.5 change by hour, season and city?
- How do fire hotspots relate to PM2.5 one to three days later?
- How do event days compare with similar non-event days?
- How long do unhealthy smog episodes last?

## How to run

You need Python, MySQL 8, and free API keys for OpenAQ and NASA FIRMS.

```bash
pip install requests httpx pandas python-dotenv
cp .env.example .env      # add your API keys
python extract.py all
```

Then run the files in `sql/` in order, from `00` to `08`, with `local_infile` enabled.

> **Note:** `sql/02_load_staging.sql` contains absolute file paths. Change them to match your machine.

The raw data is not stored in this repo, so the first download takes a while.

## Limitations

- 5 of the 9 cities have no reference-grade monitor, so they rely on low-cost sensors.
- Most reference monitor data stops in 2025 or early 2026.
- The satellite monthly fact table is currently empty.

More detail is in [`docs/`](docs/), including [data coverage](docs/COVERAGE.md) and [air quality standards](docs/STANDARDS.md).
