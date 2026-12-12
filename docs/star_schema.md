# Star Schema Architecture (`air_dw`)

## 1. Declared Grain & Cardinality

| Table | Type | Declared Grain | Primary Key | Row Count |
| :--- | :--- | :--- | :--- | ---: |
| `dim_date` | Dimension | One calendar day (`2005-01-01`–`2026-12-31`) | `date_key` (`YYYYMMDD`) | 8,035 |
| `dim_time` | Dimension | One hour of day (`0`–`23`) | `hour_key` | 24 |
| `dim_city` | Dimension | One Pakistani city | `city_key` | 9 |
| `dim_station` | Dimension | One monitoring location (`source_station_id`, `data_source`) | `station_key` | 336 |
| `dim_pollutant` | Dimension | One pollutant (`pm25`, `pm10`, `no2`, `so2`, `co`, `o3`) | `pollutant_key` | 6 |
| `dim_aqi_category` | Dimension | One US EPA AQI category (`1`–`6`) | `category_key` | 6 |
| `ref_aqi_breakpoint` | Reference | One `(pollutant_key, i_low)` AQI breakpoint band | `(pollutant_key, i_low)` | 12 |
| `dim_event` | Dimension | One verified calendar event (`event_name`, `start_date`) | `event_key` | 79 |
| `bridge_date_event` | Bridge | One `(date_key, event_key)` pair (handles overlapping events) | `(date_key, event_key)` | 380 |
| `dim_fire_region` | Dimension | One agricultural fire bounding box (`Punjab_PK`, `Punjab_Haryana_IN`) | `region_key` | 2 |
| `fact_air_quality` | Fact | One station × one pollutant × one local hour (PKT) | `(station_key, pollutant_key, date_key, hour_key)` | 1,865,174 |
| `fact_air_quality_daily` | Fact | One city × one pollutant × one `station_type` × one local day | `(city_key, pollutant_key, station_type, date_key)` | 10,625 |
| `fact_weather_hourly` | Fact | One city × one local hour (PKT) | `(city_key, date_key, hour_key)` | 466,560 |
| `fact_fire_daily` | Fact | One fire region × one day | `(region_key, date_key)` | 3,886 |
| `fact_satellite_monthly` | Fact | One city × one year × one month (modelled, kept separate) | `(city_key, year, month)` | 0 |

---

## 2. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    dim_date ||--o{ fact_air_quality : "date_key"
    dim_time ||--o{ fact_air_quality : "hour_key"
    dim_station ||--o{ fact_air_quality : "station_key"
    dim_pollutant ||--o{ fact_air_quality : "pollutant_key"
    dim_aqi_category |o--o{ fact_air_quality : "category_key"

    dim_city ||--o{ dim_station : "city_key"
    dim_pollutant ||--o{ ref_aqi_breakpoint : "pollutant_key"

    dim_date ||--o{ fact_air_quality_daily : "date_key"
    dim_city ||--o{ fact_air_quality_daily : "city_key"
    dim_pollutant ||--o{ fact_air_quality_daily : "pollutant_key"
    dim_aqi_category |o--o{ fact_air_quality_daily : "category_key"

    dim_date ||--o{ fact_weather_hourly : "date_key"
    dim_time ||--o{ fact_weather_hourly : "hour_key"
    dim_city ||--o{ fact_weather_hourly : "city_key"

    dim_date ||--o{ fact_fire_daily : "date_key"
    dim_fire_region ||--o{ fact_fire_daily : "region_key"

    dim_city ||--o{ fact_satellite_monthly : "city_key"
    dim_date |o--o{ fact_satellite_monthly : "date_key"

    dim_date ||--o{ bridge_date_event : "date_key"
    dim_event ||--o{ bridge_date_event : "event_key"

    dim_date {
        int date_key PK
        date full_date UK
        smallint year
        tinyint month
        varchar season
        tinyint is_smog_season
        tinyint is_stubble_period
        tinyint is_ramadan
        tinyint is_eid
        tinyint is_muharram
        tinyint is_public_holiday
        tinyint is_smog_emergency
    }

    dim_time {
        tinyint hour_key PK
        char hour_label
        varchar day_part
    }

    dim_city {
        int city_key PK
        varchar city_name UK
        varchar province
        tinyint is_core_city
    }

    dim_station {
        int station_key PK
        varchar source_station_id
        int city_key FK
        varchar data_source
        enum station_type
        varchar zone_type
    }

    dim_pollutant {
        int pollutant_key PK
        varchar pollutant_code UK
        decimal neqs_24h
        decimal who_24h
    }

    dim_aqi_category {
        tinyint category_key PK
        varchar category_name
        tinyint is_unhealthy_or_worse
        tinyint is_safe_for_outdoor_exercise
    }

    dim_fire_region {
        int region_key PK
        varchar region_name UK
        varchar country
    }

    dim_event {
        int event_key PK
        varchar event_name
        varchar event_type
        date start_date
        date end_date
    }

    fact_air_quality {
        int station_key PK,FK
        int pollutant_key PK,FK
        int date_key PK,FK
        tinyint hour_key PK,FK
        double concentration
        int aqi
        tinyint category_key FK
        tinyint is_interpolated
        tinyint exceeds_neqs
        tinyint exceeds_who
    }

    fact_air_quality_daily {
        int city_key PK,FK
        int pollutant_key PK,FK
        enum station_type PK
        int date_key PK,FK
        double avg_conc
        int valid_hours
        tinyint is_complete
        int daily_aqi
        tinyint category_key FK
        tinyint exceeds_neqs_day
        tinyint exceeds_who_day
    }

    fact_weather_hourly {
        int city_key PK,FK
        int date_key PK,FK
        tinyint hour_key PK,FK
        double temperature
        double humidity
        double wind_speed
        double rain_mm
        tinyint is_foggy
        tinyint is_rainy
        tinyint is_inversion_proxy
    }

    fact_fire_daily {
        int region_key PK,FK
        int date_key PK,FK
        int hotspot_count
        double avg_frp
        int high_confidence_count
    }

    fact_satellite_monthly {
        int city_key PK,FK
        smallint year PK
        tinyint month PK
        int date_key FK
        double pm25
        double aod
    }
```
