# Data Limitations & Known Caveats

1. **Multi-Year History & Reference Monitor Gaps:**
   - Only **4 of 9 cities** (`Islamabad`, `Karachi`, `Lahore`, `Peshawar`) have `Reference` monitors (US StateAir / AirNow).
   - **5 cities** (`Faisalabad`, `Rawalpindi`, `Gujranwala`, `Multan`, `Quetta`) have **zero Reference monitors** and **zero OpenAQ data prior to May/June 2025**.
   - Reference feeds ended in 2025–2026 (`2025-03-04` for Lahore/Karachi, `2025-03-25` for Peshawar, `2026-02-16` for Islamabad). Post-cutoff analysis relies solely on `Low-cost` sensors.
2. **Low-Cost Sensor Calibration Bias:**
   - Low-cost optical sensors (e.g., Clarity) systematically under-read severe PM2.5 episodes compared to Reference monitors (e.g., Lahore Nov 2024: `211.5 µg/m³` Low-cost vs `329.0 µg/m³` Reference). `Reference` and `Low-cost` series must never be averaged together.
3. **40 km Nearest-City Station Assignment:**
   - `dim_station` assigns OpenAQ locations to the nearest seeded city within `40 km`. A few stations near city/provincial borders (e.g., `DC Office Sialkot` or `Dewan Cement Hattar` if metadata coordinates fall within 40 km of Islamabad) are grouped under that nearest city.
4. **Missing Pollutants (`NO2`, `SO2`, `CO`, `O3`) & Thin `PM10`:**
   - OpenAQ has **0 rows** for `no2`, `so2`, `co`, and `o3` within 40 km of the 9 target cities.
   - `pm10` has only `5,867` raw rows across 5 Low-cost stations in Karachi and Lahore (`Nov 2023`–`Nov 2024`).
5. **Satellite Monthly Coverage & Units (`fact_satellite_monthly = 1,920` rows):**
   - Covers `2005-01`–`2024-12` (`240` months each) for `8` cities (`Lahore`, `Karachi`, `Islamabad`, `Peshawar`, `Faisalabad`, `Multan`, `Quetta`, and `Hyderabad` added with `is_core_city = 0`); `Rawalpindi` and `Gujranwala` have `0` satellite rows, and `Hyderabad` has `0` OpenAQ ground rows.
   - `fact_satellite_monthly.no2` is **satellite column density in `molecules/cm²`** (order `10^15`), **not** surface `µg/m³`—never compare it directly against NEQS/WHO `µg/m³` thresholds. `pollution_index` is `NULL`.
6. **NASA FIRMS Date Cutoff & Approximate Bounding Boxes:**
   - `VIIRS_SNPP_SP` ends `2026-08-31` and `VIIRS_SNPP_NRT` ends `2026-11-02`; `2026-11-03`–`2026-11-30` is left empty rather than mixing `VIIRS_NOAA20_NRT`.
   - `dim_fire_region` uses rectangular lat/lon boxes (`Punjab_PK` `lon < 74.6`, `Punjab_Haryana_IN` `lon >= 74.6`) rather than administrative shapefiles; `1` hotspot sits directly on `lon = 74.6` and is assigned to `Punjab_Haryana_IN`.
7. **Absent ERA5 Visibility & Proxy Inversion Flag:**
   - Open-Meteo ERA5 archive does not provide `visibility` (`fact_weather_hourly.visibility` is `NULL`). Fog (`is_foggy`) and thermal inversion (`is_inversion_proxy`) are meteorological proxies rather than direct ceilometer/radiosonde observations.
8. **Correlation vs. Causation:**
   - Weather and lagged fire correlations (`vw_weather_air_daily`, `vw_fire_lag`) measure statistical association only and do not isolate causal contributions from local traffic, industry, or brick kilns.
9. **SCD Type 1 & Legacy `VALUES()` Syntax:**
   - Dimension updates use SCD Type 1 (overwriting attributes in place). `04` and `06` use `VALUES(col)` in `ON DUPLICATE KEY UPDATE`, which triggers MySQL 8.0.46 Warning `1287` (deprecated, still functional in 8.0.x).
