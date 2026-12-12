# Enterprise Bus Matrix (`air_dw`)

Maps each business process (fact table) to its conformed and role-specific dimensions.

| Fact Table | Grain | `dim_date` | `dim_time` | `dim_city` | `dim_pollutant` | `dim_station` | `dim_aqi_category` | `dim_fire_region` | `dim_event` (via bridge) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`fact_air_quality`** | Station × Pollutant × Hour | **X** | **X** | *(via `dim_station`)* | **X** | **X** | **X** | — | *(via `dim_date`)* |
| **`fact_air_quality_daily`** | City × Pollutant × `station_type` × Day | **X** | — | **X** | **X** | *(aggregated by `station_type`)* | **X** | — | *(via `dim_date`)* |
| **`fact_weather_hourly`** | City × Hour | **X** | **X** | **X** | — | — | — | — | *(via `dim_date`)* |
| **`fact_fire_daily`** | Fire Region × Day | **X** | — | — | — | — | — | **X** | *(via `dim_date`)* |
| **`fact_satellite_monthly`** | City × Year × Month | **X** *(1st of month)* | — | **X** | — | — | — | — | *(via `dim_date`)* |

### Conformed Dimension Notes
- **`dim_date` (`date_key` = `YYYYMMDD`)** is the primary conformed time spine enabling drill-across between air quality, weather, fire hotspots, and calendar events (`vw_weather_air_daily`, `vw_fire_lag`, `vw_event_effect`).
- **`dim_city` (`city_key`)** conforms city-level daily air quality, hourly weather, and monthly satellite data across the 9 Pakistani cities (`Islamabad`, `Rawalpindi`, `Lahore`, `Faisalabad`, `Karachi`, `Peshawar`, `Multan`, `Gujranwala`, `Quetta`).
- **`dim_time` (`hour_key` `0`–`23`)** conforms diurnal profiles across `fact_air_quality` and `fact_weather_hourly`.
- **`dim_pollutant` (`pollutant_key`)** conforms statutory/guideline thresholds (Pakistan NEQS `S.R.O. 1062(I)/2010` and WHO 2021 AQG) across hourly and daily air-quality facts.
