# Data Dictionary (`air_stg` & `air_dw`)

> All column types and nullability match `information_schema.COLUMNS` in MySQL `8.0.46`.

---

## 1. Data Warehouse Layer (`air_dw`)

### Dimensions, Bridge & Reference Tables

#### `dim_date` (`8,035` rows; `2005-01-01`–`2026-12-31`)
| Column | Type | Key | Source / Transformation Rule |
| :--- | :--- | :---: | :--- |
| `date_key` | `int` | PK | `YYYYMMDD` integer from recursive CTE |
| `full_date` | `date` | UK | Calendar date (`2005-01-01`..`2026-12-31`) |
| `day`, `month`, `quarter` | `tinyint` | — | `DAY()`, `MONTH()`, `QUARTER()` |
| `month_name`, `day_of_week` | `varchar(12)/(10)` | — | `MONTHNAME()`, `DAYNAME()` |
| `year` | `smallint` | — | `YEAR()` |
| `is_weekend` | `tinyint(1)` | — | `1` for Saturday/Sunday (`DAYOFWEEK IN (1,7)`) |
| `season` | `varchar(10)` | — | `Winter` (12–2), `Spring` (3–4), `Summer` (5–9), `Autumn` (10–11) |
| `is_smog_season` | `tinyint(1)` | — | `1` for Oct–Jan (`MONTH IN (10,11,12,1)`) |
| `is_stubble_period` | `tinyint(1)` | — | `1` for Oct–Nov (`MONTH IN (10,11)`) |
| `is_public_holiday`, `is_ramadan`, `is_eid`, `is_muharram`, `is_smog_emergency`, `is_road_closure_or_event` | `tinyint(1)` | — | Derived from `bridge_date_event` + `dim_event` in `04_integration_dims.sql` |

#### `dim_time` (`24` rows)
| Column | Type | Key | Source / Transformation Rule |
| :--- | :--- | :---: | :--- |
| `hour_key` | `tinyint` | PK | `0`–`23` (PKT local hour) |
| `hour_label` | `char(5)` | — | `'00:00'`–`'23:00'` |
| `day_part` | `varchar(15)` | — | `Morning rush` (6–9), `Daytime` (10–16), `Evening` (17–21), `Late night` (22–5) |

#### `dim_city` (`10` rows)
| Column | Type | Key | Source / Transformation Rule |
| :--- | :--- | :---: | :--- |
| `city_key` | `int` | PK | Surrogate `AUTO_INCREMENT` |
| `city_name` | `varchar(40)` | UK | `Islamabad`, `Rawalpindi`, `Lahore`, `Faisalabad`, `Karachi`, `Peshawar`, `Multan`, `Gujranwala`, `Quetta`, `Hyderabad` |
| `province` | `varchar(40)` | — | Province / ICT |
| `latitude`, `longitude` | `double` | — | City centroid coordinates |
| `is_core_city` | `tinyint(1)` | — | `1` for 6 core cities; `0` for Multan, Gujranwala, Quetta, Hyderabad |
| `twin_city_group` | `varchar(20)` | — | `'Twin Cities'` for Islamabad & Rawalpindi; else `NULL` |

#### `dim_station` (`336` rows)
| Column | Type | Key | Source / Transformation Rule |
| :--- | :--- | :---: | :--- |
| `station_key` | `int` | PK | Surrogate `AUTO_INCREMENT` |
| `source_station_id` | `varchar(50)` | UK | OpenAQ `location_id` |
| `station_name` | `varchar(255)` | — | OpenAQ `location_name` |
| `city_key` | `int` | FK | Nearest `dim_city` within `40 km` (`ST_Distance_Sphere`) |
| `data_source` | `varchar(100)` | UK | OpenAQ `provider` |
| `station_type` | `enum('Reference','Low-cost')` | — | `'Reference'` if `is_monitor=1` or `%AirNow%`/`%StateAir%`; else `'Low-cost'` |
| `zone_type` | `varchar(30)` | — | Deterministic rule (`Reference/Embassy`, `Industrial`, `Traffic`, `Residential`, `Peri-Urban`, fallback `Unknown`) |
| `latitude`, `longitude` | `double` | — | Station coordinates |
| `first_reading_date` | `date` | — | `LEAST(existing, MIN(ts_utc + 5h))` |

#### `dim_pollutant` (`6` rows) & `ref_aqi_breakpoint` (`12` rows) & `dim_aqi_category` (`6` rows)
- **`dim_pollutant`**: `pollutant_key` (PK), `pollutant_code` (UK: `pm25`, `pm10`, `no2`, `so2`, `co`, `o3`), `pollutant_name`, `unit` (`µg/m³`), `neqs_24h`, `who_24h`, `neqs_annual`, `who_annual` (`decimal(8,2)`).
- **`ref_aqi_breakpoint`**: `(pollutant_key, i_low)` (PK), `c_low`, `c_high` (`decimal(8,1)`), `i_low`, `i_high` (`int`), `trunc_digits` (`tinyint`). US EPA 2024 breakpoints (`325.4` for PM2.5 AQI=500).
- **`dim_aqi_category`**: `category_key` (PK `1`–`6`), `category_name`, `min_aqi`, `max_aqi`, `health_message`, `is_unhealthy_or_worse`, `is_safe_for_outdoor_exercise`.

#### `dim_event` (`79` rows), `bridge_date_event` (`380` rows), `dim_fire_region` (`2` rows)
- **`dim_event`**: `event_key` (PK), `event_name`, `event_type`, `start_date`, `end_date`, `source_link` (from `stg_calendar`).
- **`bridge_date_event`**: `(date_key, event_key)` (PK), resolves many-to-many overlapping event windows.
- **`dim_fire_region`**: `region_key` (PK), `region_name` (UK: `Punjab_PK`, `Punjab_Haryana_IN`), `country`, `min_lat`, `max_lat`, `min_lon`, `max_lon`.

---

### Fact Tables (`air_dw`)

#### `fact_air_quality` (`1,865,174` rows)
| Column | Type | Key | Rule |
| :--- | :--- | :---: | :--- |
| `station_key`, `pollutant_key`, `date_key`, `hour_key` | `int / int / int / tinyint` | PK, FK | Composite grain: Station × Pollutant × Date × Hour |
| `concentration` | `double` | — | Clean/interpolated value in `µg/m³` (`0..1000`) |
| `aqi` | `int` | — | US EPA 2024 linear AQI (extended >500 via Hazardous slope) |
| `category_key` | `tinyint` | FK | Mapped AQI category (`1`–`6`) |
| `reading_count`, `expected_count` | `int` | — | `0` / `1` when `is_interpolated = 1` |
| `is_interpolated` | `tinyint(1)` | — | `1` for `1`–`3h` linear gap-fill; `0` for measured |
| `exceeds_neqs`, `exceeds_who` | `tinyint(1)` | — | Informational hourly comparison vs 24h limits |

#### `fact_air_quality_daily` (`10,625` rows)
| Column | Type | Key | Rule |
| :--- | :--- | :---: | :--- |
| `city_key`, `pollutant_key`, `station_type`, `date_key` | `int / int / enum / int` | PK, FK | Composite grain: City × Pollutant × `station_type` × Date |
| `avg_conc`, `max_conc`, `min_conc` | `double` | — | Daily city-type aggregations |
| `hours_over_neqs`, `hours_over_who` | `int` | — | Sum of hourly exceedances |
| `valid_hours`, `station_count` | `int` | — | `COUNT(DISTINCT hour_key)`, `COUNT(DISTINCT station_key)` |
| `is_complete` | `tinyint(1)` | — | `1` iff `valid_hours >= 18` |
| `daily_aqi`, `category_key` | `int / tinyint` | FK | EPA 2024 AQI on `avg_conc` |
| `exceeds_neqs_day`, `exceeds_who_day` | `tinyint(1)` | — | `1` iff `is_complete = 1 AND avg_conc > limit` |

#### `fact_weather_hourly` (`466,560` rows)
- PK: `(city_key, date_key, hour_key)`. Measures: `temperature`, `humidity`, `dew_point`, `wind_speed`, `wind_direction`, `rain_mm`, `pressure`, `cloud_cover`, `visibility` (`NULL`). Flags: `is_foggy`, `is_rainy`, `is_inversion_proxy`.

#### `fact_fire_daily` (`3,886` rows)
- PK: `(region_key, date_key)`. Measures: `hotspot_count` (`int`), `avg_frp` (`double`), `high_confidence_count` (`int`).

#### `fact_satellite_monthly` (`1,920` rows; `2005-01`–`2024-12` across 8 cities)
- PK: `(city_key, year, month)`, FK `date_key` -> `dim_date`. Measures: `pm25` (`µg/m³`), `aod` (unitless Aerosol Optical Depth), `no2` (**tropospheric/total column density in `molecules/cm²`, NOT `µg/m³`**), `rain_mm` (`mm`), `pollution_index` (`NULL` in `pk_city_monthly_final.csv`), `source_label`.

---

## 2. Staging & Clean Layer (`air_stg`)

| Table | Rows | Purpose |
| :--- | ---: | :--- |
| `stg_openaq` | 1,832,222 | Raw hourly OpenAQ CSV landing (`location_id`, `sensor_id`, `location_name`, `provider`, `is_monitor`, `lat`, `lon`, `parameter`, `unit`, `ts_utc`, `value`, `observed_count`, `expected_count`, `loaded_at`) |
| `stg_weather` | 466,560 | Raw Open-Meteo ERA5 hourly CSV (`city_name`, `ts_local`, `temperature_2m`, `relative_humidity_2m`, `dew_point_2m`, `precipitation`, `pressure_msl`, `wind_speed_10m`, `wind_direction_10m`, `cloud_cover`) |
| `stg_fire` | 628,198 | Raw NASA FIRMS VIIRS hotspots (`latitude`, `longitude`, `bright_ti4`, `acq_date`, `acq_time`, `satellite`, `confidence`, `frp`, `daynight`) |
| `stg_calendar` | 79 | Verified Pakistan holidays, Ramadan/Eid/Muharram, and smog closures (`event_name`, `event_type`, `start_date`, `end_date`, `source_link`) |
| `stg_satellite` | 1,920 | 20-year monthly satellite CSV landing (`pk_city_monthly_final.csv`) |
| `air_dedup` | 1,832,222 | PKT-converted, deduplicated OpenAQ series |
| `air_flagged` | 1,832,222 | Tagged with `reject_reason` |
| `dq_rejects` | 27,708 | Rejected rows (`27,132` `negative_or_extreme`, `576` `stuck_sensor_12h`) |
| `air_valid` | 1,804,514 | Validated non-rejected OpenAQ readings |
| `air_loc_buckets` | 336 | Deterministic `MOD(ABS(location_id), 16)` batching map |
| `air_grid` | 2,799,855 | Continuous hourly spine per `(location_id, parameter)` |
| `air_clean` | 1,865,174 | Valid + `<= 3h` interpolated readings (`60,660` interpolated = `3.25%`) |
| `etl_log` | 27 | Audit log (`run_id`, `run_ts`, `step`, `source`, `rows_read`, `rows_loaded`, `rows_rejected`, `note`) |
