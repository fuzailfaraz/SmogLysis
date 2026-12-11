# Data Coverage Report (`2021-01-01` to `2026-11-30`)

> **Honesty note:** All counts below are measured directly from the flattened CSV files in `data/csv/` and OpenAQ metadata (`data/raw/openaq/locations.json`). Gaps and thin coverage are reported as observed and are never fabricated or backfilled beyond the documented `<= 3h` interpolation rule in SQL Step 5.

---

## 1. CSV Row Counts

| File | Rows | Date Range | Notes |
| :--- | ---: | :--- | :--- |
| `data/csv/openaq_hourly.csv` | **1,832,222** | `2021-01-01 05:00` – `2026-12-01 04:00` PKT | UTC `2021-01-01 00:00` – `2026-11-30 23:00` converted to PKT (UTC+5); includes `27,106` negative sentinels (`< 0`) and `26` extreme values (`> 1000`) to be rejected/logged in Step 5 |
| `data/csv/weather_hourly.csv` | **466,560** | `2021-01-01 00:00` – `2026-11-30 23:00` PKT | Complete `9 cities × 2,160 days × 24 hours`, `0` nulls |
| `data/csv/fire_hotspots.csv` | **628,198** | `2021-01-01` – `2026-11-02` | `VIIRS_SNPP_SP` through `2026-08-31`; `VIIRS_SNPP_NRT` `2026-09-01`–`2026-11-02` (see Section 4) |
| `data/csv/calendar.csv` | `0` (template) | — | To be populated in Phase 3 |
| `data/csv/satellite_monthly.csv` | `0` (template) | — | Optional TrendDetector CSV not provided |

---

## 2. OpenAQ Stations per City and Type (within 40 km)

From `locations.json`, **394** locations in Pakistan fall within 40 km of the 9 target cities:
- **336** locations have measurements in `2021-01-01` to `2026-11-30` (341 active sensors across `pm25` and `pm10`).
- **58** locations in `locations.json` have `datetimeFirst = null` and `datetimeLast = null` (never reported data).

| City | Core? | Reference Stations | Low-cost Stations | Total Active Stations | Reference Gap Warning |
| :--- | :---: | ---: | ---: | ---: | :--- |
| **Islamabad** | Yes | 2 | 27 | 29 | Reference stopped `2026-02-16` |
| **Karachi** | Yes | 1 | 56 | 57 | Reference stopped `2025-03-04` |
| **Lahore** | Yes | 1 | 98 | 99 | Reference stopped `2025-03-04` |
| **Peshawar** | Yes | 1 | 22 | 23 | Reference stopped `2025-03-25` |
| **Faisalabad** | Yes | **0** | 44 | 44 | **Lacks Reference monitor** |
| **Rawalpindi** | Yes | **0** | 19 | 19 | **Lacks Reference monitor** (nearby Islamabad US monitors map to Islamabad) |
| **Gujranwala** | No | **0** | 25 | 25 | **Lacks Reference monitor** |
| **Multan** | No | **0** | 20 | 20 | **Lacks Reference monitor** |
| **Quetta** | No | **0** | 20 | 20 | **Lacks Reference monitor** |
| **Total** | — | **5** | **331** | **336** | 5 of 9 cities have zero Reference monitors |

---

## 3. OpenAQ Date Range & Hours Present per City, Pollutant, and Station Type

> **Pollutant availability:** Only **`pm25`** (`1,826,355` rows) and **`pm10`** (`5,867` rows) exist in OpenAQ for the 9 Pakistani cities (100% in `µg/m³`). **`no2`, `so2`, `co`, and `o3` have ZERO measurements** in OpenAQ within 40 km of any target city.

| City | Pollutant | Station Type | Stations | Total Rows | Valid Rows (`0..1000`) | Distinct Hours (PKT) | First Reading (PKT) | Last Reading (PKT) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- | :--- |
| Faisalabad | `pm25` | Low-cost | 44 | 242,329 | 242,329 | 12,558 | `2025-06-23 11:00` | `2026-12-01 04:00` |
| Gujranwala | `pm25` | Low-cost | 25 | 149,245 | 149,245 | 12,793 | `2025-06-13 19:00` | `2026-12-01 04:00` |
| Islamabad | `pm25` | Reference | 2 | 49,551 | 44,207 | 34,556 | `2021-01-01 05:00` | `2026-02-16 18:00` |
| Islamabad | `pm25` | Low-cost | 27 | 126,896 | 126,896 | 13,154 | `2025-05-06 12:00` | `2026-12-01 04:00` |
| Karachi | `pm25` | Reference | 1 | 31,466 | 22,696 | 31,466 | `2021-01-01 05:00` | `2025-03-04 17:00` |
| Karachi | `pm25` | Low-cost | 56 | 198,279 | 198,279 | 15,092 | `2023-11-28 21:00` | `2026-12-01 04:00` |
| Karachi | `pm10` | Low-cost | 4 | 2,430 | 2,430 | 2,430 | `2023-11-28 21:00` | `2024-11-07 18:00` |
| Lahore | `pm25` | Reference | 1 | 30,855 | 23,206 | 30,855 | `2021-01-01 05:00` | `2025-03-04 17:00` |
| Lahore | `pm25` | Low-cost | 98 | 513,018 | 513,018 | 24,306 | `2023-11-28 21:00` | `2026-12-01 04:00` |
| Lahore | `pm10` | Low-cost | 1 | 3,437 | 3,411 | 3,437 | `2023-11-28 21:00` | `2024-04-24 07:00` |
| Multan | `pm25` | Low-cost | 20 | 92,761 | 92,761 | 12,734 | `2025-06-16 11:00` | `2026-12-01 04:00` |
| Peshawar | `pm25` | Reference | 1 | 31,020 | 25,677 | 31,020 | `2021-01-01 05:00` | `2025-03-25 00:00` |
| Peshawar | `pm25` | Low-cost | 22 | 135,697 | 135,697 | 13,054 | `2025-06-02 15:00` | `2026-12-01 04:00` |
| Quetta | `pm25` | Low-cost | 20 | 96,275 | 96,275 | 12,717 | `2025-06-16 13:00` | `2026-12-01 04:00` |
| Rawalpindi | `pm25` | Low-cost | 19 | 128,963 | 128,963 | 13,115 | `2025-05-30 11:00` | `2026-12-01 04:00` |

### Key OpenAQ Coverage Caveats
1. **Multi-year history (`2021`–`2024`)** exists **only** for Reference monitors in 4 cities (Islamabad, Karachi, Lahore, Peshawar), plus Low-cost Clarity sensors starting late Nov 2023 in Karachi and Lahore.
2. **Five cities (Faisalabad, Rawalpindi, Gujranwala, Multan, Quetta)** have **no data at all prior to May/June 2025**, and **zero Reference monitors**.
3. **Reference monitor cutoff in 2025–2026:** US StateAir/AirNow feeds for Karachi and Lahore ended `2025-03-04`, Peshawar ended `2025-03-25`, and Islamabad ended `2026-02-16`. Post-cutoff coverage in those cities comes solely from Low-cost sensors.
4. **Reference sentinel values:** `27,106` negative values (primarily AirNow `-999.0` sentinel hours) exist in the Reference series and reduce valid Reference hours (e.g., Lahore Reference `30,855` raw rows → `23,206` valid hours).
5. **`PM10` is thin:** Only 5 Low-cost stations in Karachi and Lahore between Nov 2023 and Nov 2024 (`5,867` total rows). Multi-year `PM10` and any `NO2`/`SO2`/`CO`/`O3` analysis cannot be supported from OpenAQ.

---

## 4. Weather & Fire Coverage

- **Open-Meteo Weather (`weather_hourly.csv`):** Complete `466,560` rows (`2021-01-01 00:00` to `2026-11-30 23:00` PKT, `51,840` hours per city × `9` cities), zero nulls across all 8 weather variables (`visibility` is not available in ERA5 archive).
- **NASA FIRMS VIIRS (`fire_hotspots.csv`):** `628,198` deduplicated hotspots (`303,976` in `Punjab_PK` box, `324,222` in `Punjab_Haryana_IN` box; `1` hotspot sits directly on the shared `74.6` longitude boundary). Confidence breakdown: `515,007` nominal (`n`), `92,965` low (`l`), `20,226` high (`h`).
  - **2026-11 gap (`2026-11-03` – `2026-11-30`):** Per NASA FIRMS `/api/data_availability`, `VIIRS_SNPP_SP` ends `2026-08-31` and `VIIRS_SNPP_NRT` ends `2026-11-02`. To avoid mixing different satellite instruments (`VIIRS_NOAA20_NRT`) mid-series, `2026-11-03`..`2026-11-30` is left empty and documented honestly.
