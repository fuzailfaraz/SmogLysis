# Change Log

All deviations, bug fixes, and schema/pipeline adjustments are logged here with their justification.

---

## Phase 2 — Data Acquisition (`extract.py`)

1. **Switched OpenAQ historical download from `/v3/sensors/{id}/hours` API to OpenAQ AWS S3 bulk archive (`openaq-data-archive`):**
   - *Reason:* During initial execution, OpenAQ v3 `/hours` suffered `408 Request Timeout` on multi-year pagination and enforces a strict `60 req/min` rate limit (~3,264 worst-case pages > 1 hour). Per Phase 2 instructions, switched to the public S3 bulk archive (`raw_openaq_s3()`), downloading 88,438 daily `.csv.gz` files across 336 active locations, cached immutably per `(location_id, year)` in `data/raw/openaq_s3/`, and aggregated to the exact same `openaq_hourly.csv` schema using `locations.json` metadata.
   - *Aggregation detail:* Sub-hourly S3 readings are floored to UTC hour; if valid (`>= 0`) and sentinel (`-999.0`) readings occur in the same hour, sentinels are excluded from the hourly mean, while all-sentinel hours retain their negative mean so `sql/05_integration_clean.sql` logs them in `dq_rejects`.
2. **Adjusted NASA FIRMS `VIIRS_SNPP_SP` vs `VIIRS_SNPP_NRT` cutoff from `90` days to `105` days (with NRT fallback up to `130` days):**
   - *Reason:* Verified via FIRMS `/api/data_availability` that `VIIRS_SNPP_SP` ends `2026-08-31` (101 days before `2026-12-10`), so a 90-day cutoff would have dropped `2026-09-01`–`2026-09-10`. Also documented that `VIIRS_SNPP_NRT` terminates `2026-11-02` (not backfilled with `VIIRS_NOAA20`).
3. **Engineering fixes in `extract.py` (no business-rule change):**
   - Added `httpx` fallback when `requests` is absent, explicit `encoding="utf-8"` for Windows `cp1252` safety, immutable caching (`locations.json`, `satellite_monthly.csv`), `Int64` nullable integer formatting for `observed_count`/`expected_count`, and exponential backoff retries.

---

## Phase 3 — Reference Data & Standards (`sql/03_dw_schema.sql`, `data/csv/calendar.csv`)

4. **Updated `dim_pollutant` statutory/guideline values (`sql/03_dw_schema.sql`):**
   - *Reason:* Verified against Pakistan NEQS `S.R.O. 1062(I)/2010` and WHO 2021 Global Air Quality Guidelines (see `docs/STANDARDS.md`). Filled previously `NULL` limits: `no2` (`neqs_24h = 80`, `neqs_annual = 40`), `so2` (`neqs_24h = 120`, `neqs_annual = 80`), and `co` (`who_24h = 4000 µg/m³` = `4 mg/m³`).
5. **Fixed PM2.5 Hazardous upper AQI breakpoint from `500.4` to `325.4` (`sql/03_dw_schema.sql`):**
   - *Reason:* Per US EPA 2024 PM2.5 NAAQS/AQI revision (`EPA-454/B-24-002`, effective May 6, 2024), AQI=500 corresponds to `325.4 µg/m³`, not the legacy `500.4 µg/m³` ceiling.
6. **Added `is_muharram` flag to `dim_date` (`sql/03_dw_schema.sql`):**
   - *Reason:* `04_integration_dims.sql` documented `Muharram` as an `event_type`, but `dim_date` lacked a corresponding flag column.

---

## Phase 4 — Staging Load (`sql/02_load_staging.sql`)

7. **Updated `LOAD DATA LOCAL INFILE` file paths and nullable numeric guards (`sql/02_load_staging.sql`):**
   - *Reason:* Replaced template `'C:/dwh-air-quality/data/csv/...'` paths with `'F:/BS DS 01/Projects/SmogLysis/data/csv/...'`, added `@var` + `NULLIF(@var, '')` for numeric columns (`value`, `lat`, `lon`, `latitude`, `longitude`, `year`, `month`) under MySQL 8 strict mode, and expanded profiling queries to check `unit`, `value > 1000`, duplicate `(location_id, parameter, ts_utc)` keys, and `stg_calendar` counts.

---

## Phase 5 — Warehouse Build & Integration (`sql/03`–`sql/06`)

8. **Added `ix_ff_date` index and `fact_satellite_monthly.date_key` FK to `dim_date` (`sql/03_dw_schema.sql`):**
   - *Reason:* Ensures every fact table carries a date key linked by FK to conformed `dim_date`.
9. **Fixed `VARCHAR`/`BIGINT` join mismatch and added `is_muharram` mapping (`sql/04_integration_dims.sql`, `sql/06_load_facts.sql`):**
   - *Reason:* `dim_station.source_station_id` (`VARCHAR(50)`) joined to `BIGINT` `location_id` without `CAST(... AS CHAR)` prevented index lookup on `uq_station`.
10. **Hardened `NULL` rejection and strict `'µg/m³'` unit validation (`sql/05_integration_clean.sql`):**
    - *Reason:* Draft `CASE` allowed `value IS NULL` through as valid and used `NOT LIKE '%g/m%'` (which would not reject `mg/m³` or `ng/m³`). Added explicit `null_value` rejection, exact microgram unit whitelist, and a max interpolated gap verification query (`<= 3` hours).
11. **Added US EPA "Beyond the AQI" (`> 500`) handling and fixed `74.6` fire-region boundary overlap (`sql/06_load_facts.sql`):**
    - *Reason:* Concentrations exceeding the AQI=500 breakpoint (`325.4 µg/m³` PM2.5; `604 µg/m³` PM10) previously produced `NULL` AQI/category; now extend linearly per EPA TAD and map to `category_key = 6` (`Hazardous`). Made `Punjab_PK` longitude upper bound exclusive (`< 74.6`) so the 1 hotspot at `lon = 74.6` maps solely to `Punjab_Haryana_IN`.
12. **Eliminated wide-row CTAS bottleneck, tuned session sort/temp buffers, and batched 1.8M–2.8M row operations into 16 deterministic station buckets (`sql/05_integration_clean.sql`, `sql/06_load_facts.sql`):**
    - *Reason:* Unchunked `1.83M`-row `ROW_NUMBER()` + `INSERT` under MySQL `8.0.46`'s default `128 MB` `innodb_buffer_pool_size` and `256 KB` `sort_buffer_size` triggered a Windows `APPCRASH` (`0x80000003`) in `mysqld.exe`. Replaced wide `CTAS` with narrow explicit schemas, added `air_loc_buckets` (`MOD(ABS(location_id), 16)`) and `MOD(station_key, 16)` stored-procedure batching with per-bucket `COMMIT` (keeping each station's full multi-year series intact so all 12h stuck-sensor and 3h gap-interpolation rules remain exact), cast `ROW_NUMBER()` subtraction operands to `SIGNED`, and raised session sort/temp/timeout buffers. Business rules unchanged.

---

## Phase 6 — Semantic Layer & OLAP (`sql/07_views.sql`, `sql/08_olap_operations.sql`)

13. **Fixed unsigned subtraction, exposed `is_muharram`, and added `Muharram` to `vw_event_effect` (`sql/07_views.sql`):**
    - *Reason:* `TO_DAYS(full_date) - ROW_NUMBER()` in `vw_smog_episodes` subtracted `BIGINT UNSIGNED` and risked out-of-range errors; wrapped `ROW_NUMBER()` in `CAST(... AS SIGNED)`. Exposed `d.is_muharram` in `vw_pm25_daily` and added `'Muharram'` to `vw_event_effect` (excluding `is_muharram` from the non-event baseline).
14. **Preserved `Reference` vs `Low-cost` separation, guarded `STDDEV_POP` division by zero, fixed gap-aware `LAG` in C3, and cast `d.year` in `WITH ROLLUP` (`sql/08_olap_operations.sql`):**
    - *Reason:* Queries `8.1` (Lahore roll-up), `8.2` (drill-down), and `8.3` (Lahore month×year slice) previously mixed `Reference` and `Low-cost` readings; filtered `station_type = 'Reference'` in `8.1` Lahore roll-up and grouped by `station_type` in `8.2` and `8.3`. Wrapped `STDDEV_POP(...)` denominators in `NULLIF(..., 0)` in `8.6`, enforced `DATEDIFF(full_date, prev_date) = 1` in `8.9` C3, and used `CAST(d.year AS CHAR)` in `8.1` `WITH ROLLUP`.

---

## Phase A — Satellite Ingestion & Station `zone_type` Enrichment

15. **Archived `pk_city_monthly_final.csv` and ingested 20-year satellite data (`extract.py`, `sql/03_dw_schema.sql`, `sql/09_tests.sql`):**
    - *Reason:* Copied `pk_city_monthly_final.csv` to `data/raw/satellite/` (preserving root original), added `sat` flattening in `extract.py` (`month` `YYYY-MM-DD` -> `year`, `month`), added `Hyderabad` (`Sindh`, `is_core_city = 0`) to `dim_city` (`10` cities total) per user approval, and loaded `1,920` rows into `stg_satellite` -> `fact_satellite_monthly` (`2005`–`2024`, `8` cities). Updated `09_tests.sql` (`dim_city_count_10`) and documented `no2` as `molecules/cm²`.
16. **Added deterministic, idempotent `zone_type` classification (`sql/04_integration_dims.sql`):**
    - *Reason:* Populated `dim_station.zone_type` (`Residential`: 152, `Unknown`: 109, `Peri-Urban`: 29, `Industrial`: 22, `Traffic`: 19, `Reference/Embassy`: 5) using station metadata regexes and `> 12 km` city-center distance without altering the 40 km `city_key` mapping.

---

## Step 2 — Runtime & API Reliability Fixes (`analytics/`, `app/main.py`)

17. **Replaced `scipy`/`sklearn`/`pymannkendall` runtime dependencies with pure NumPy/Pandas equivalents (`analytics/calibration.py`, `analytics/trends.py`, `analytics/simulator.py`):**
    - *Reason:* Windows Application Control on this host blocks compiled `.pyd` extensions inside `scipy` and `scikit-learn`. Reimplemented OLS calibration, tie-corrected Mann-Kendall + Sen's slope (exact numerical match to `pymannkendall`), and a pure-NumPy CART GBDT (`simulator_models.json` instead of `.joblib`), plus added 20% chronological holdout metrics alongside 5-fold CV and a warm-temp/inversion consistency warning.
18. **Added Karachi calibration quality gate & fixed `/api/map`, `/api/trends`, `/api/overview`, and `/api/olap` bugs (`analytics/calibration.py`, `app/main.py`):**
    - *Reason:* Enforced `MIN_CALIBRATION_R2 = 0.50` so Karachi's weak 85-day overlap fit (`R² = 0.1028`, `+66.67` intercept) falls back to the pooled model (`R² = 0.8804`) with an explicit warning. Fixed `pm10` bleed-through in `/api/map`'s `fact_air_quality_daily` `LEFT JOIN`, added AQI/category enrichment on `/api/map`, replaced hardcoded `ff.region_key = 1` in `/api/trends` with `region_name = 'Punjab_PK'` (+ `Punjab_Haryana_IN`), updated `is_pooled_fallback` propagation in `/api/overview`, scoped `/api/olap` province event filters, and added `GET /api/meta`.

---

## Step 3 (Phase D) — Interactive Observatory Frontend (`app/static/`)

19. **Built 5-tab Interactive Observatory UI (`app/static/index.html`, `app/static/styles.css`, `app/static/app.js`):**
    - *Features:* Global Sensor Tier Lens (`Reference Only` | `Low-cost Raw` | `Calibrated Estimate` with live R² disclosure banner), Leaflet Geo-Wind & Cross-Border Fire Attribution map with 24h playback and `zone_type` filter, 20-year Satellite (`2005–2024`) + Ground (`2021–2026`) Time Machine with Mann-Kendall slopes and Lahore 136-day episode replay, Pure-NumPy GBDT What-If Policy Simulator with EPA 2024 AQI gauge, clickable Province→City→Station→Hour OLAP Explorer with season-matched event impacts, and Data Quality X-Ray.

---

## Step 4 (Phase E) — Tests, Packaging & Documentation Sync

20. **Added `requirements.txt`, `tests/test_api_and_models.py`, and updated `README.md`:**
    - *Reason:* Codified runtime dependencies (excluding `scipy`/`scikit-learn` blocked by host Application Control), added automated `pytest` verification for US EPA 2024 AQI parity against live SQL, calibration safeguards, Mann-Kendall math, simulator bounds, and FastAPI endpoints, and updated `README.md` for 10 cities + 1,920 satellite rows + Observatory launch instructions.
