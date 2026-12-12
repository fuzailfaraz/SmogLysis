# ETL Design & Business Rules

## 1. Pipeline Architecture
```
Raw Sources (immutable)          Staging & Cleaning (air_stg)           Star Schema (air_dw)         Semantic Layer (air_dw)
───────────────────────          ────────────────────────────           ────────────────────         ───────────────────────
OpenAQ S3 (.csv.gz) ──┐
Open-Meteo ERA5 API ──┼─▶ extract.py ─▶ data/csv/*.csv ─▶ 02_load_staging.sql ─▶ stg_* ─▶ 05_integration_clean.sql ─▶ air_clean (+ dq_rejects)
NASA FIRMS API      ──┤                                                                          │
Verified Calendar   ──┘                                                                          ▼
                                                                       04_integration_dims.sql ─▶ dim_* / bridge_date_event
                                                                       06_load_facts.sql       ─▶ fact_*
                                                                                                 │
                                                                                                 ▼
                                                                       07_views.sql            ─▶ vw_* (Power BI)
```

---

## 2. Staging & Data Quality Rules (`sql/05_integration_clean.sql`)

1. **Deduplication (`air_dedup`):**
   - Converts `ts_utc` (`UTC`) to Pakistan Standard Time (`ts_local = ts_utc + INTERVAL 5 HOUR`).
   - Deduplicates `(location_id, parameter, ts_local)` using `ROW_NUMBER() OVER (PARTITION BY location_id, parameter, ts_local ORDER BY sensor_id)`.
2. **Rejection Rules (`dq_rejects`):**
   Every rejected row is logged in `air_stg.dq_rejects` with its `reason`:
   - `null_value`: `value IS NULL`.
   - `negative_or_extreme`: `value < 0 OR value > 1000` (catches AirNow `-999.0` sentinels and sensor spikes; `27,132` rows rejected).
   - `non_ugm3_unit`: `unit` not in `('µg/m³', 'ug/m³', 'ug/m3', 'µg/m3')` (prevents `mg/m³` or `ng/m³` unscaled mixing).
   - `stuck_sensor_12h`: `>= 12` consecutive hours of identical `value` on the same `(location_id, parameter)` (`576` rows rejected).
3. **Gap Interpolation (`<= 3` hours):**
   - Builds an hourly grid (`air_grid`) per `(location_id, parameter)` using `air_loc_buckets` (`MOD(ABS(location_id), 16)` stored-procedure batching).
   - Missing gaps of **`1`–`3` consecutive hours** are linearly interpolated between the nearest preceding and following valid readings, tagged `is_interpolated = 1`, `reading_count = 0`, `expected_count = 1`.
   - Gaps `> 3` hours are **never** interpolated. Observed result: `1,865,174` clean rows, `60,660` interpolated (`3.25%`), max gap = `3` hours.

---

## 3. Dimension Integration & SCD Policy (`sql/04_integration_dims.sql`)

- **Station-to-City Mapping:** `dim_station` maps each OpenAQ location to its nearest `dim_city` within `40 km` using `ST_Distance_Sphere` (explicitly casting `source_station_id` / `location_id` to preserve index usage).
- **Sensor Separation (`station_type`):** Classified as `'Reference'` when `is_monitor = 1` or `data_source` matches `%AirNow%` / `%StateAir%`; otherwise `'Low-cost'`. `ENUM('Reference','Low-cost')` orders `'Reference'` first.
- **SCD Policy (Type 1):** Dimensions (`dim_station`, `dim_event`) use **SCD Type 1** (`ON DUPLICATE KEY UPDATE`), preserving manual `zone_type` tags (`COALESCE`) and `LEAST(first_reading_date, ...)`. Historical station attribute changes are not versioned (documented as a design choice).
- **Overlapping Events (`bridge_date_event`):** `dim_event` rows are exploded into `(date_key, event_key)` pairs via `BETWEEN start_date AND end_date` and rolled up into boolean flags on `dim_date` (`is_ramadan`, `is_eid`, `is_muharram`, `is_public_holiday`, `is_smog_emergency`, `is_road_closure_or_event`).
- **Unknown / Orphan Handling:** `09_tests.sql` enforces zero orphan FKs across all fact and bridge tables; `category_key` is `NULL` only for pollutants without defined AQI breakpoints (`no2`, `so2`, `co`, `o3` — currently `0` rows in `fact_air_quality`).

---

## 4. Fact Load & Derived Rules (`sql/06_load_facts.sql`)

- **US EPA 2024 AQI (`EPA-454/B-24-002`):**
  - `PM2.5` truncated to `1` decimal (`Hazardous` upper breakpoint = `325.4 µg/m³` at AQI `500`); `PM10` truncated to integer (`604 µg/m³` at AQI `500`).
  - **"Beyond the AQI" (`> 325.4` PM2.5 or `> 604` PM10):** Scaled linearly using the `301–500` Hazardous slope and mapped to `category_key = 6` (`Hazardous`), ensuring severe smog hours never become `NULL`.
- **Daily Completeness & Exceedance (`fact_air_quality_daily`):**
  - Grain: `(city_key, pollutant_key, station_type, date_key)` — keeping `Reference` and `Low-cost` strictly separated.
  - `is_complete = (valid_hours >= 18)` (75% of 24 hours).
  - `exceeds_neqs_day` and `exceeds_who_day` are `1` **only** when `is_complete = 1` and `avg_conc` exceeds `neqs_24h` / `who_24h`.
- **Weather Proxy Flags (`fact_weather_hourly`):**
  - `is_foggy`: `relative_humidity_2m >= 90 AND (temperature_2m - dew_point_2m) <= 2 AND wind_speed_10m <= 10`.
  - `is_rainy`: `precipitation >= 0.1 mm`.
  - `is_inversion_proxy`: `(hour >= 22 OR hour <= 9) AND temperature_2m <= 10 AND wind_speed_10m <= 5`.
- **Fire Region Boundary (`fact_fire_daily`):**
  - `Punjab_PK`: `lon >= 69.9 AND lon < 74.6`; `Punjab_Haryana_IN`: `lon >= 74.6 AND lon <= 77.0` (exclusive upper bound prevents double-counting the `1` hotspot at `lon = 74.6`).
- **Performance & Memory Batching:** `fact_air_quality` (`1.86M` rows) is loaded in `16` deterministic `MOD(station_key, 16)` buckets with per-bucket `COMMIT` to stay within Windows MySQL 8.0 buffer-pool limits.
