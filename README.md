# 🌫️ SmogLysis — Pakistan Air-Quality Data Warehouse

A Kimball-style MySQL 8.0+ data warehouse, BI semantic layer, and interactive web observatory analyzing air quality (`PM2.5`, `PM10`), ERA5 meteorology, NASA FIRMS VIIRS fire hotspots, verified Pakistan calendar/policy events (`2021-01-01` to `2026-11-30`), and 20-year satellite monthly series (`2005-01` to `2024-12`) across **10 Pakistani cities** (`Islamabad`, `Rawalpindi`, `Lahore`, `Faisalabad`, `Karachi`, `Peshawar`, `Multan`, `Gujranwala`, `Quetta`, and `Hyderabad` for satellite coverage).

## Data (January 2005 / January 2021 to November 2026)

| Dataset | Source | Rows Extracted |
| :--- | :--- | ---: |
| Hourly air quality (`2021–2026`) | OpenAQ | 1,832,222 |
| Hourly weather (`2021–2026`) | Open-Meteo ERA5 | 466,560 |
| Fire hotspots (`2021–2026-11-02`) | NASA FIRMS VIIRS | 628,198 |
| Monthly satellite (`2005–2024`, 8 cities) | NASA MERRA-2 / OMI / GPM | 1,920 |
| Verified calendar events | Official / News | 79 |

## Repository Structure

```text
SmogLysis/
├── extract.py                  # Data acquisition (OpenAQ S3, Open-Meteo ERA5, NASA FIRMS, Satellite CSV)
├── requirements.txt            # Python runtime dependencies
├── .env.example                # Environment variable template (copy to .env)
├── analytics/                  # Pure-NumPy/Pandas engines (OLS calibration, Mann-Kendall, GBDT simulator)
├── app/                        # FastAPI backend + Leaflet/ECharts Observatory UI (app/static/)
├── powerbi/SmogLysis.pbix      # 7-page Power BI workbook (Groups A–G)
├── tests/test_api_and_models.py# Automated pytest suite for AQI parity, models & API endpoints
├── sql/
│   ├── 00_create_databases.sql # Create air_stg and air_dw (utf8mb4) + enable local_infile
│   ├── 01_staging_tables.sql   # Staging tables + dq_rejects + etl_log
│   ├── 02_load_staging.sql     # LOAD DATA LOCAL INFILE + profiling checks
│   ├── 03_dw_schema.sql        # Star schema (10 dims/bridge/ref, 5 facts) + seed data
│   ├── 04_integration_dims.sql # Load dim_station (<=40 km), dim_event, bridge_date_event
│   ├── 05_integration_clean.sql# Deduplicate, UTC->PKT, reject, <=3h linear interpolation
│   ├── 06_load_facts.sql       # Load 5 facts + US EPA 2024 AQI + daily completeness
│   ├── 07_views.sql            # 9 semantic views (vw_*) for Power BI & OLAP
│   ├── 08_olap_operations.sql  # 29 OLAP & BI evidence queries
│   └── 09_tests.sql            # 31 automated PASS/FAIL data-quality checks
└── docs/
    ├── star_schema.md          # Mermaid ERD, declared grain, cardinality
    ├── DATA_DICTIONARY.md      # Full column-level dictionary (air_stg & air_dw)
    ├── BUS_MATRIX.md           # Fact-to-conformed-dimension matrix
    ├── ETL_DESIGN.md           # Cleaning, interpolation, AQI, weather/fire & SCD rules
    ├── OLAP_RESULTS.md         # Verified query outputs, EXPLAIN plans & readings
    ├── POWERBI_HANDOFF.md      # Import list, relationships, DAX measures, pages A–G
    ├── LIMITATIONS.md          # Coverage gaps, Low-cost bias, caveats
    ├── COVERAGE.md             # Measured CSV & station coverage report
    ├── STANDARDS.md            # Pakistan NEQS, WHO 2021, US EPA 2024 AQI audit
    ├── OPEN_ITEMS.md           # Excluded unverified calendar events
    ├── REVIEW.md               # Phase 0 static architecture audit
    └── CHANGES.md              # Full changelog across Phases 2–6
```

## Reproducible Setup & Execution Order

You need Python 3.10+, MySQL 8.0+, and free API keys for OpenAQ and NASA FIRMS.

1. **Install dependencies & configure environment:**
   ```bash
   pip install -r requirements.txt
   cp .env.example .env   # add OPENAQ_API_KEY, FIRMS_MAP_KEY, MYSQL_PASSWORD
   ```
2. **Acquire data (if `data/csv/` is not already populated):**
   ```bash
   python extract.py all   # plus `python extract.py sat` if pk_city_monthly_final.csv is in data/raw/satellite/
   ```
   > **Note:** Raw data is gitignored; `sql/02_load_staging.sql` contains machine-specific `LOAD DATA LOCAL INFILE` paths—update them to match your workspace.
3. **Run SQL pipeline in order (`00`–`09`) in PowerShell:**
   ```powershell
   $env:MYSQL_PWD = "<YOUR_MYSQL_PASSWORD>"
   $mysql = "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe"
   $scripts = @(
     "sql\00_create_databases.sql",
     "sql\01_staging_tables.sql",
     "sql\02_load_staging.sql",
     "sql\03_dw_schema.sql",
     "sql\04_integration_dims.sql",
     "sql\05_integration_clean.sql",
     "sql\06_load_facts.sql",
     "sql\07_views.sql",
     "sql\08_olap_operations.sql",
     "sql\09_tests.sql"
   )
   foreach ($s in $scripts) {
     Get-Content -Raw $s -Encoding UTF8 | & $mysql -h 127.0.0.1 -P 3306 -u root --local-infile=1 --default-character-set=utf8mb4 --show-warnings
   }
   ```
4. **Launch the Interactive Observatory & Run Tests:**
   ```bash
   python -m analytics.run_all            # trains OLS calibration, Mann-Kendall & GBDT artifacts
   pytest -v                              # runs tests/test_api_and_models.py against live air_dw
   uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
   Open `http://127.0.0.1:8000` in your browser, or connect Power BI (`powerbi/SmogLysis.pbix`) to `air_dw` following [docs/POWERBI_HANDOFF.md](docs/POWERBI_HANDOFF.md).

## Key Limitations

- 5 of the 9 ground-monitored cities have no Reference-grade monitor and rely on Low-cost sensors starting May/June 2025; `Hyderabad` has `240` satellite monthly rows (`2005–2024`) with `0` OpenAQ ground rows.
- Reference monitor feeds ended in 2025 or early 2026; `no2`/`so2`/`co`/`o3` have `0` surface rows in OpenAQ PK (`fact_satellite_monthly.no2` is satellite column density in `molecules/cm²`).
- Calibration toggles and What-If predictions in the Observatory UI are model estimates computed read-only over `air_dw` and never mutate stored warehouse facts.
- See [docs/LIMITATIONS.md](docs/LIMITATIONS.md) and [docs/COVERAGE.md](docs/COVERAGE.md) for full details.
