# Phase 0 — Codebase & Architecture Review

> **Status:** Pre-execution static audit of all workspace scripts (`extract.py` and `00`–`08`). No code has been modified or executed yet.

---

## 1. Repository & Environment Issues

| Severity | File | Finding |
| :--- | :--- | :--- |
| **High** | Workspace layout | All `.sql` files sit in the repository root rather than `sql/` as referenced by `extract.py` (`sql/02_load_staging.sql`) and project structure. |
| **High** | `02_load_staging.sql` (lines 10, 22, 36, 48, 59) | `LOAD DATA LOCAL INFILE` hardcodes `'C:/dwh-air-quality/data/csv/...'`, which does not match the actual Windows workspace path (`F:/BS DS 01/Projects/SmogLysis/data/csv/...`). |
| **High** | Workspace root | Missing `.env`, `.env.example`, `.gitignore`, and `docs/` directory. |

---

## 2. MySQL 8.0+ Compatibility & Syntax Audit

| Area | File & Line | Status & Finding |
| :--- | :--- | :--- |
| **Window functions & `WINDOW` clause** | `04` (L10), `05` (L28–31, 85–86), `07` (L23, 53–63, 92, 98), `08` (L155–165, 187, 218) | Syntax is valid in MySQL 8.0+. However, see **unsigned arithmetic** risk in `07` L92 (`TO_DAYS(full_date) - ROW_NUMBER()`). |
| **`WITH ROLLUP` + `GROUPING()`** | `08_olap_operations.sql` (L9–18) | Valid in MySQL 8.0.12+. `IF(GROUPING(d.year), '** ALL YEARS **', d.year)` implicitly coerces `SMALLINT` to `VARCHAR`; explicit `CAST(d.year AS CHAR)` is cleaner. |
| **`ONLY_FULL_GROUP_BY`** | `02`, `04`, `05`, `06`, `07`, `08` | Checked all `GROUP BY` blocks. `04` L14–17 aggregates all non-grouped columns; `06` L72–76 uses `DATE_FORMAT(f.acq_date, ...)` which is functionally dependent on `GROUP BY f.acq_date` in MySQL 8.0; `08` L202 groups by both `v.city_name` and `p.who_24h`; `08` L218 applies `RANK()` after `GROUP BY`. All pass `ONLY_FULL_GROUP_BY`. |
| **Reserved words** | `02` L71/78, `08` L82 | `rows` (reserved in MySQL 8.0.2+) and `dec` (reserved) are properly backticked (`` `rows` ``, `` `dec` ``). `cube_result` avoids reserved `CUBE`. |
| **`VALUES()` in `ON DUPLICATE KEY UPDATE`** | `04` (L20–22, 36), `06` (L22–24, 47–50, 65–68, 77–78, 84–85) | **Deprecated in MySQL 8.0.20+** (triggers Warning 1287; removed in newer 8.4/9.x contexts depending on mode). Still executes on 8.0.x with warnings, or needs alias syntax where supported. |
| **`LOAD DATA LOCAL INFILE` options** | `00` (L12), `02` (L10–67) | Requires `SET GLOBAL local_infile = 1` (needs `SYSTEM_VARIABLES_ADMIN` / `SUPER`) **and** client-side `--local-infile=1` (CLI) or `OPT_LOCAL_INFILE=1` (Workbench). `LINES TERMINATED BY '\n'` will leave trailing `\r` in the final column if any manually edited CSV (e.g., `calendar.csv`) uses Windows CRLF (`\r\n`). |
| **`TINYINT(1)` display width** | `03_dw_schema.sql` | Deprecated in MySQL 8.0.17+ (generates Warning 1681, not an error). |
| **Recursive CTE depth** | `03_dw_schema.sql` (L3, 110, 120) | `dim_date` (2005–2026) needs ~8,035 iterations; `cte_max_recursion_depth = 20000` is sufficient. |

---

## 3. Bugs & Logic Errors

### Critical / High Bugs
1. **Unit filter allows `mg/m³` and `ng/m³` into `µg/m³` (`05_integration_clean.sql` L25):**
   - `WHEN COALESCE(y.unit, '') NOT LIKE '%g/m%' THEN 'non_ugm3_unit'` matches `'mg/m³'`, `'kg/m3'`, and `'ng/m3'` in addition to `'µg/m³'`/`'ug/m3'`. If CO or another gas is reported in `mg/m³`, it will pass unscaled and corrupt `concentration` by 1,000x.
2. **`NULL` concentrations are NOT rejected and bypass `air_valid` (`05_integration_clean.sql` L23–27):**
   - `y.value < 0 OR y.value > 1000` evaluates to `UNKNOWN` when `y.value IS NULL`. Neither `COALESCE(y.unit, '')` nor `y.value > 0` catches `NULL`, so `reject_reason` becomes `NULL` (valid). Any `NULL` row in `stg_openaq` enters `air_valid` and corrupts the `COUNT(v.value)` interpolation grouping.
3. **Type mismatch `VARCHAR = BIGINT` disables index on `dim_station` (`04` L30, `06` L17 & L102):**
   - `dim_station.source_station_id` is `VARCHAR(50)` while `stg_openaq.location_id` / `air_clean.location_id` is `BIGINT`. Comparing string to integer forces implicit numeric conversion and prevents index lookup on `source_station_id`/`uq_station`.
4. **AQI breakpoint gaps cause validation failure (`03` L149–159, `06` L19–21, 44–46, 107):**
   - `ref_aqi_breakpoint` only defines breakpoints for `pm25` (up to `500.4`) and `pm10` (up to `604`).
   - Any `no2`, `so2`, `co`, `o3` readings—**and** any Lahore/Punjab PM2.5 reading between `500.5` and `1000`—will get `aqi = NULL` and `category_key = NULL`.
   - Consequently, validation query `06` L107 (`daily rows with NULL aqi`, expected to return 0) **will fail**.
5. **Reference and Low-cost stations mixed in `08_olap_operations.sql`:**
   - Queries `8.1` (L21–37), `8.2` (L45–70), and `8.3` Lahore slice (L76–86) do not filter by `station_type` (and in `fact_air_quality_daily`, where Reference and Low-cost have separate rows per city-day, `AVG(f.avg_conc)` mixes both equally). This violates the project's sensor-separation rule.
6. **Overlapping Fire Region longitude boundary (`03` L163, `06` L75):**
   - `Punjab_PK` (`min_lon=69.9, max_lon=74.6`) and `Punjab_Haryana_IN` (`min_lon=74.6, max_lon=77.0`) share `74.6`. Since `06` L75 uses `BETWEEN`, any hotspot at `longitude = 74.6` is double-counted in both regions.
7. **Windows UTF-8 encoding crash in `extract.py` (L61, 79, 92, 104, 120, 135, 152, 158):**
   - `Path.read_text()` and `Path.write_text()` omit `encoding="utf-8"`. On Windows (default `cp1252`), non-ASCII characters (e.g., `µg/m³` or station names) will raise `UnicodeEncodeError`/`UnicodeDecodeError`.
8. **Silent overwrites violating raw immutability / persistence in `extract.py`:**
   - `raw_openaq()` (L61) overwrites `locations.json` unconditionally on every run.
   - `csv_calendar_and_satellite()` (L158) overwrites `satellite_monthly.csv` with an empty header whenever `SAT_COLMAP` is empty.
9. **Empty `NULL` numeric fields in `02_load_staging.sql`:**
   - Columns like `value`, `lat`, `lon` in `stg_openaq` and `latitude`, `longitude` in `stg_fire` are loaded directly without `@var` + `NULLIF(@var, '')`. Under MySQL 8 default strict SQL mode, any empty CSV field fails `LOAD DATA`.

### Medium Bugs & Subtle Edge Cases
10. **OpenAQ pagination & rate-limit fragility (`extract.py` L69–80):**
    - `time.sleep(0.4)` (150 req/min) will likely hit OpenAQ v3 rate limits (60 req/min).
    - All pages for a sensor are buffered in memory and written only after the final page; any failure mid-sensor discards all fetched pages (not resumable within a sensor).
    - `OPENAQ_KEY` or `FIRMS_KEY` being `None` is not guarded before making requests.
    - `ts_utc` string normalization (`.replace("T", " ").replace("Z", "")`) will break MySQL `DATETIME` parsing if OpenAQ returns `+00:00` offsets.
11. **Empty glob crash in `extract.py` (L138, L143):**
    - `pd.concat(parts)` and `pd.concat(fs)` raise `ValueError: No objects to concatenate` if `openmeteo/` or `firms/` has zero files.
12. **Stuck-sensor island logic ignores time gaps (`05` L29–32):**
    - `ROW_NUMBER()` operates on existing rows in `air_dedup` without checking whether consecutive timestamps are 1 hour apart. Twelve identical readings separated by multi-day gaps will be falsely flagged as `stuck_sensor_12h`.
13. **Dedup tie-breaker (`05` L10):**
    - `ORDER BY sensor_id` arbitrarily keeps the lowest `sensor_id` if two sensors at one location overlap for the same parameter and hour.
14. **Multi-station daily aggregation bias (`06` L39–40):**
    - `SUM(f.exceeds_neqs)` / `SUM(f.exceeds_who)` sums across all stations in a city-type-day (can exceed 24 when multiple stations exist), while `COUNT(DISTINCT f.hour_key)` counts the union of hours across stations rather than requiring a single station's 18h completeness.
15. **Gap-aware `LAG` bug (`08` L187):**
    - `LAG(pm25_avg) OVER (PARTITION BY city_name ORDER BY full_date)` treats the prior *available* complete day as "yesterday" even if weeks of data are missing between them.
16. **Division by zero in `08` correlation queries (L126–137):**
    - If `STDDEV_POP(...)` is `0` (e.g., 1 day of data or all-zero hotspots in a period), division by zero triggers MySQL warnings (returns `NULL`).
17. **Unsigned subtraction risk in `07` L92:**
    - `TO_DAYS(full_date) - ROW_NUMBER() OVER (...)`: `ROW_NUMBER()` returns `BIGINT UNSIGNED`. While `TO_DAYS('2021-01-01')` (~738,156) exceeds row counts here, explicit `CAST(... AS SIGNED)` prevents `BIGINT UNSIGNED value is out of range` errors.
18. **`Muharram` missing from `dim_date` flags (`03` L11–12, `04` L48–55):**
    - `04` L33 lists `Muharram` as an `event_type`, but `dim_date` has no `is_muharram` column and `04` does not aggregate it. Also `vw_event_effect` (`07` L66–86) omits `Muharram` and `Road Closure/Event`.

---

## 4. Risky Assumptions

1. **OpenAQ v3 endpoint schema (`extract.py` L57, 71, 122–125):** Assumes `/v3/locations?iso=PK`, `/v3/sensors/{id}/hours` with `datetime_from`/`datetime_to`, `loc["isMonitor"]`, `loc["provider"]["name"]`, `r["period"]["datetimeFrom"]["utc"]`, and `r["coverage"]["observedCount"]`. Must be verified with a small live test in Phase 2.
2. **FIRMS API date semantics & rate limits (`extract.py` L99–106):** Assumes `VIIRS_SNPP_NRT` (< 90 days) vs `VIIRS_SNPP_SP` (>= 90 days) boundary has no gap, and makes ~860 unthrottled requests with no sleep.
3. **Open-Meteo archive lag (`extract.py` L90):** Assumes `2026-11-30` is available in the ERA5 archive (`archive-api.open-meteo.com`).
4. **NEQS values (`03` L136–138):** `no2`, `so2`, `co`, `o3` have `NULL` NEQS limits in `dim_pollutant`, and PM2.5/PM10 values have a `!! VERIFY` comment.
5. **Unmapped cities check (`06` L110–111):** Check `'weather rows with no air city'` assumes every one of the 9 seeded cities has at least one OpenAQ station within 40 km—likely false for some secondary/core cities.
6. **Coordinates validity (`04` L13):** `ST_Distance_Sphere` errors if any OpenAQ station has invalid lat/lon outside `[-90,90]` / `[-180,180]`.
7. **`zone_type` manual tagging (`03` L25, `04` L2):** Assumes manual post-load updates to `dim_station.zone_type`, which is never automated.

---

## 5. Data Warehouse Principles Audit (Pre-Execution)

| Principle | Current Compliance | Gaps Found |
| :--- | :--- | :--- |
| **Subject-oriented** | Met | Organised around air quality, weather, fire, and satellite subjects. |
| **Integrated** | **Partial** | `05` L25 (`%g/m%`) risks mixing `mg/m³` into `µg/m³`; `08` mixes `Reference` and `Low-cost` in 3 queries. |
| **Time-variant** | **Partial** | `fact_satellite_monthly` uses `(year, month)` instead of a `date_key` FK to `dim_date`. |
| **Non-volatile** | **Partial** | Facts use idempotent upserts; however `extract.py` overwrites `locations.json` and `satellite_monthly.csv`. |
| **Layering** | Met (with note) | `air_stg` hosts both raw (`stg_*`) and intermediate clean tables (`air_clean`); BI reads `air_dw` views/tables only. |
| **Kimball grain declaration** | Met in SQL | Grain is declared in `03_dw_schema.sql` comments; Bus Matrix and Data Dictionary remain to be written. |
| **Conformed dimensions** | **Partial** | `dim_date`, `dim_city`, `dim_time`, `dim_pollutant` are conformed, except `fact_satellite_monthly` lacks `dim_date` FK and `fact_air_quality` reaches `dim_city` only via `dim_station`. |
| **Surrogate keys & Unknowns** | **Partial** | Surrogate PKs exist on `dim_city`, `dim_station`, `dim_pollutant`, `dim_event`, `dim_fire_region` (and smart/code keys on `dim_date`, `dim_time`, `dim_aqi_category`). No Unknown (`-1`) member exists; `aqi`/`category_key` become `NULL` when unmapped. |
| **Additive / semi-additive rules** | Met | Averages (`avg_conc`, `concentration`) are never summed; `is_complete` and exceedance flags are computed cleanly. |
| **Referential integrity & Indexes** | **Partial** | FKs exist on facts, but `06` disables `foreign_key_checks = 0` during load, `VARCHAR = BIGINT` breaks `dim_station` index usage, and `EXPLAIN` has not yet been verified. |
| **Slowly Changing Dimensions** | **Undocumented** | Implemented implicitly as Type 1 (`ON DUPLICATE KEY UPDATE`), preserving `zone_type` and `LEAST(first_reading_date)`, with no documented SCD policy. |
| **Sensor & satellite separation** | **Partial** | `fact_satellite_monthly` is separate, but `08` mixes `Reference` and `Low-cost` in 3 queries. |
| **Idempotency & Auditability** | **Partial** | Scripts are designed to be re-runnable, but `etl_log` lacks `rows_read`/`rows_rejected` in `04` and `06`, and idempotency has not been tested. |
