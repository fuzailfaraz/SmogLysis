# Power BI Handoff Guide (`air_dw`)

## 1. Connection & Import Rules
- **Connect ONLY to `air_dw`** (MySQL connector: `127.0.0.1:3306`, database `air_dw`). **Never import `air_stg`.**
- **Recommended Tables & Views to Import:**
  - **Dimensions:** `dim_date`, `dim_time`, `dim_city`, `dim_station`, `dim_pollutant`, `dim_aqi_category`, `dim_fire_region`, `dim_event`, `bridge_date_event`.
  - **Facts:** `fact_air_quality_daily` (fast city/daily visuals), `fact_weather_hourly`, `fact_fire_daily`, and optionally `fact_air_quality` (1.86M rows — import only for hourly/station-level pages or use `vw_city_hourly_profile`).
  - **Semantic Views (optional pre-joined shortcuts):** `vw_pm25_daily`, `vw_city_pm25_daily`, `vw_city_hourly_profile`, `vw_weather_air_daily`, `vw_fire_lag`, `vw_event_effect`, `vw_smog_episodes`, `vw_longest_episode`, `vw_station_quality`.

---

## 2. Star-Schema Relationships (Single-Direction `Dim -> Fact`)
Configure all relationships as **Many-to-One (`* : 1`)**, **Single cross-filter direction (`Dim -> Fact`)**:
- `dim_date[date_key]` `1 -> *` `fact_air_quality[date_key]`, `fact_air_quality_daily[date_key]`, `fact_weather_hourly[date_key]`, `fact_fire_daily[date_key]`
- `dim_time[hour_key]` `1 -> *` `fact_air_quality[hour_key]`, `fact_weather_hourly[hour_key]`
- `dim_city[city_key]` `1 -> *` `dim_station[city_key]`, `fact_air_quality_daily[city_key]`, `fact_weather_hourly[city_key]`
- `dim_station[station_key]` `1 -> *` `fact_air_quality[station_key]`
- `dim_pollutant[pollutant_key]` `1 -> *` `fact_air_quality[pollutant_key]`, `fact_air_quality_daily[pollutant_key]`
- `dim_aqi_category[category_key]` `1 -> *` `fact_air_quality[category_key]`, `fact_air_quality_daily[category_key]`
- `dim_fire_region[region_key]` `1 -> *` `fact_fire_daily[region_key]`
- `dim_date[date_key]` `1 -> *` `bridge_date_event[date_key]` `* <- 1` `dim_event[event_key]` *(enable bi-directional filter on the bridge only if slicing directly by `dim_event[event_name]`)*

> **Critical Rule:** Always filter or slice by `station_type` (`Reference` vs `Low-cost`) so the two sensor tiers are never averaged together unless using `vw_city_pm25_daily` (which explicitly prioritizes `Reference` per city-day).

---

## 3. Core DAX Measures

```dax
Average PM2.5 =
CALCULATE(
    AVERAGE(fact_air_quality_daily[avg_conc]),
    dim_pollutant[pollutant_code] = "pm25",
    fact_air_quality_daily[is_complete] = 1
)

Exceedance Days (WHO) =
CALCULATE(
    SUM(fact_air_quality_daily[exceeds_who_day]),
    dim_pollutant[pollutant_code] = "pm25",
    fact_air_quality_daily[is_complete] = 1
)

Exceedance Days (NEQS) =
CALCULATE(
    SUM(fact_air_quality_daily[exceeds_neqs_day]),
    dim_pollutant[pollutant_code] = "pm25",
    fact_air_quality_daily[is_complete] = 1
)

% Safe Hours =
VAR SafeHours =
    CALCULATE(
        COUNTROWS(fact_air_quality),
        dim_pollutant[pollutant_code] = "pm25",
        fact_air_quality[is_interpolated] = 0,
        dim_aqi_category[is_safe_for_outdoor_exercise] = 1
    )
VAR TotalHours =
    CALCULATE(
        COUNTROWS(fact_air_quality),
        dim_pollutant[pollutant_code] = "pm25",
        fact_air_quality[is_interpolated] = 0
    )
RETURN DIVIDE(SafeHours, TotalHours, 0)

Days Unhealthy or Worse =
CALCULATE(
    COUNTROWS(fact_air_quality_daily),
    dim_pollutant[pollutant_code] = "pm25",
    fact_air_quality_daily[is_complete] = 1,
    dim_aqi_category[is_unhealthy_or_worse] = 1
)
```

---

## 4. Global Slicers & Report Pages (Groups A–G)

**Global Slicers (sync across pages):** `station_type` (`Reference` / `Low-cost`), `dim_city[city_name]`, `dim_date[year]`, `dim_date[season]`.

| Page | BI Group | Focus & Key Visuals | Source Table / View |
| :--- | :--- | :--- | :--- |
| **Page 1** | **A — Geography & Stations** | City ranking bar chart, province trend line, intra-city station table (`station_type` split) | `fact_air_quality_daily`, `fact_air_quality`, `dim_station` |
| **Page 2** | **B — Temporal & Episodes** | Monthly/seasonal heatmap, diurnal hour-of-day U-curve (`dim_time`), 7-day MA trend, longest smog episodes table | `vw_city_hourly_profile`, `vw_city_pm25_daily`, `vw_longest_episode` |
| **Page 3** | **C — Weather & Inversion** | PM2.5 vs temp/wind/humidity scatter, Rain vs Dry day-over-day delta bar, Foggy vs Inversion vs Normal KPIs | `vw_weather_air_daily` |
| **Page 4** | **D — Crop Stubble Fires** | Punjab (`PK` vs `IN`) daily hotspot area chart + Oct–Dec lagged correlation (`lag0`–`lag3`) | `fact_fire_daily`, `vw_fire_lag` |
| **Page 5** | **E — Calendar Events** | Event vs season-matched baseline % change (`Eid`, `Ramadan`, `Muharram`, `Public Holiday`, `Smog Emergency`) | `vw_event_effect`, `dim_event` |
| **Page 6** | **F — Standards & Health** | Days over WHO (`15`) vs NEQS (`35`), Winter multiples of WHO, `% Safe Hours` gauge, School Advisory (`AQI >= 201`) calendar | `fact_air_quality_daily`, `dim_aqi_category` |
| **Page 7** | **G — Data Quality & Coverage** | Station completeness %, interpolated %, first/last active date, Reference cutoff & 5-city gap callout | `vw_station_quality` |
