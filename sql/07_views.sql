-- STEP 7 | SEMANTIC LAYER (views). Power BI connects to these (plus the dim_/fact_ tables).
USE air_dw;

-- 7.1 PM2.5 daily, one row per city / station_type / day, with all date + city + category attributes.
--     Only COMPLETE days (>= 18 valid hours) are exposed.
CREATE OR REPLACE VIEW vw_pm25_daily AS
SELECT f.city_key, c.city_name, c.province, f.date_key, d.full_date, d.year, d.quarter, d.month, d.month_name, d.season,
       d.day_of_week, d.is_weekend, d.is_smog_season, d.is_stubble_period, d.is_public_holiday, d.is_ramadan, d.is_eid,
       d.is_muharram, d.is_smog_emergency, d.is_road_closure_or_event, f.station_type, f.avg_conc AS pm25_avg, f.max_conc AS pm25_max,
       f.valid_hours, f.station_count, f.daily_aqi, k.category_name, k.is_unhealthy_or_worse, k.is_safe_for_outdoor_exercise,
       f.exceeds_neqs_day, f.exceeds_who_day
FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key
JOIN dim_date d ON d.date_key = f.date_key
LEFT JOIN dim_aqi_category k ON k.category_key = f.category_key
WHERE f.is_complete = 1;

-- 7.2 ONE PM2.5 series per city-day for time-series / correlation work: Reference monitors preferred, else Low-cost.
--     (station_type is an ENUM, so ORDER BY puts 'Reference' first.) State this rule in the report.
CREATE OR REPLACE VIEW vw_city_pm25_daily AS
SELECT * FROM (
  SELECT v.*, ROW_NUMBER() OVER (PARTITION BY v.city_key, v.date_key ORDER BY v.station_type) AS rn FROM vw_pm25_daily v) x
WHERE rn = 1;

-- 7.3 Hourly profile: average PM2.5 by city, hour, day part, season, Ramadan flag, station type
CREATE OR REPLACE VIEW vw_city_hourly_profile AS
SELECT c.city_name, t.hour_key, t.day_part, d.season, d.is_ramadan, d.is_weekend, st.station_type,
       AVG(f.concentration) AS pm25_avg, COUNT(*) AS readings
FROM fact_air_quality f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_station st ON st.station_key = f.station_key
JOIN dim_city c ON c.city_key = st.city_key
JOIN dim_date d ON d.date_key = f.date_key
JOIN dim_time t ON t.hour_key = f.hour_key
WHERE f.is_interpolated = 0
GROUP BY c.city_name, t.hour_key, t.day_part, d.season, d.is_ramadan, d.is_weekend, st.station_type;

-- 7.4 Air + weather per day (conformed dimensions: city_key + date_key)
CREATE OR REPLACE VIEW vw_weather_air_daily AS
SELECT a.city_name, a.full_date, a.season, a.pm25_avg, w.avg_temp, w.min_temp, w.avg_humidity, w.avg_wind,
       w.rain_mm, w.foggy_hours, w.inversion_hours
FROM vw_city_pm25_daily a
JOIN (SELECT city_key, date_key, AVG(temperature) AS avg_temp, MIN(temperature) AS min_temp, AVG(humidity) AS avg_humidity,
             AVG(wind_speed) AS avg_wind, SUM(rain_mm) AS rain_mm, SUM(is_foggy) AS foggy_hours,
             SUM(is_inversion_proxy) AS inversion_hours
      FROM fact_weather_hourly GROUP BY city_key, date_key) w
  ON w.city_key = a.city_key AND w.date_key = a.date_key;

-- 7.5 Fire lag: Punjab (PK) hotspots shifted 1/2/3 days vs PM2.5. A date spine keeps LAG on real calendar days.
CREATE OR REPLACE VIEW vw_fire_lag AS
SELECT s.city_name, s.full_date, s.pm25_avg, s.hotspots,
       LAG(s.hotspots, 1) OVER w AS hotspots_lag1, LAG(s.hotspots, 2) OVER w AS hotspots_lag2,
       LAG(s.hotspots, 3) OVER w AS hotspots_lag3
FROM (SELECT c.city_name, d.full_date, a.pm25_avg, COALESCE(fr.hotspot_count, 0) AS hotspots
      FROM dim_date d
      CROSS JOIN dim_city c
      LEFT JOIN vw_city_pm25_daily a ON a.city_key = c.city_key AND a.date_key = d.date_key
      LEFT JOIN (SELECT ff.date_key, ff.hotspot_count FROM fact_fire_daily ff
                 JOIN dim_fire_region r ON r.region_key = ff.region_key AND r.region_name = 'Punjab_PK') fr
        ON fr.date_key = d.date_key
      WHERE d.full_date BETWEEN '2021-01-01' AND '2026-11-30' AND c.is_core_city = 1) s
WINDOW w AS (PARTITION BY s.city_name ORDER BY s.full_date);

-- 7.6 Event effect: PM2.5 on event days vs a SEASON-MATCHED baseline of non-event days
CREATE OR REPLACE VIEW vw_event_effect AS
SELECT city_name, event_type, season, ROUND(pm25_event, 1) AS pm25_event, ROUND(pm25_baseline, 1) AS pm25_baseline,
       ROUND(100 * (pm25_event - pm25_baseline) / pm25_baseline, 1) AS pct_change
FROM (
  SELECT city_name, 'Eid' AS event_type, season,
         AVG(CASE WHEN is_eid = 1 THEN pm25_avg END) AS pm25_event,
         AVG(CASE WHEN is_eid + is_ramadan + is_muharram + is_public_holiday + is_smog_emergency = 0 THEN pm25_avg END) AS pm25_baseline
  FROM vw_city_pm25_daily GROUP BY city_name, season
  UNION ALL
  SELECT city_name, 'Ramadan', season, AVG(CASE WHEN is_ramadan = 1 THEN pm25_avg END),
         AVG(CASE WHEN is_eid + is_ramadan + is_muharram + is_public_holiday + is_smog_emergency = 0 THEN pm25_avg END)
  FROM vw_city_pm25_daily GROUP BY city_name, season
  UNION ALL
  SELECT city_name, 'Muharram', season, AVG(CASE WHEN is_muharram = 1 THEN pm25_avg END),
         AVG(CASE WHEN is_eid + is_ramadan + is_muharram + is_public_holiday + is_smog_emergency = 0 THEN pm25_avg END)
  FROM vw_city_pm25_daily GROUP BY city_name, season
  UNION ALL
  SELECT city_name, 'Public Holiday', season, AVG(CASE WHEN is_public_holiday = 1 THEN pm25_avg END),
         AVG(CASE WHEN is_eid + is_ramadan + is_muharram + is_public_holiday + is_smog_emergency = 0 THEN pm25_avg END)
  FROM vw_city_pm25_daily GROUP BY city_name, season
  UNION ALL
  SELECT city_name, 'Smog Emergency', season, AVG(CASE WHEN is_smog_emergency = 1 THEN pm25_avg END),
         AVG(CASE WHEN is_eid + is_ramadan + is_muharram + is_public_holiday + is_smog_emergency = 0 THEN pm25_avg END)
  FROM vw_city_pm25_daily GROUP BY city_name, season) e
WHERE pm25_event IS NOT NULL;

-- 7.7 Smog episodes (gaps-and-islands): consecutive days at Unhealthy or worse
CREATE OR REPLACE VIEW vw_smog_episodes AS
SELECT city_name, MIN(full_date) AS start_date, MAX(full_date) AS end_date, COUNT(*) AS days, ROUND(AVG(pm25_avg), 1) AS avg_pm25
FROM (SELECT city_name, full_date, pm25_avg,
             TO_DAYS(full_date) - CAST(ROW_NUMBER() OVER (PARTITION BY city_name ORDER BY full_date) AS SIGNED) AS grp
      FROM vw_city_pm25_daily WHERE is_unhealthy_or_worse = 1) x
GROUP BY city_name, grp;

CREATE OR REPLACE VIEW vw_longest_episode AS
SELECT city_name, start_date, end_date, days, avg_pm25 FROM (
  SELECT e.*, RANK() OVER (PARTITION BY city_name ORDER BY days DESC) AS rk FROM vw_smog_episodes e) r WHERE rk = 1;

-- 7.8 Station data quality (the data-quality dashboard page)
CREATE OR REPLACE VIEW vw_station_quality AS
SELECT st.station_key, st.station_name, c.city_name, st.station_type, st.zone_type, p.pollutant_code,
       MIN(d.full_date) AS first_day, MAX(d.full_date) AS last_day,
       COUNT(*) AS hours_present, SUM(f.is_interpolated) AS hours_interpolated,
       TIMESTAMPDIFF(HOUR, MIN(TIMESTAMP(d.full_date, MAKETIME(f.hour_key, 0, 0))),
                           MAX(TIMESTAMP(d.full_date, MAKETIME(f.hour_key, 0, 0)))) + 1 AS hours_expected,
       ROUND(100 * (COUNT(*) - SUM(f.is_interpolated)) /
             (TIMESTAMPDIFF(HOUR, MIN(TIMESTAMP(d.full_date, MAKETIME(f.hour_key, 0, 0))),
                                  MAX(TIMESTAMP(d.full_date, MAKETIME(f.hour_key, 0, 0)))) + 1), 1) AS completeness_pct,
       ROUND(100 * SUM(f.is_interpolated) / COUNT(*), 1) AS interpolated_pct, ROUND(AVG(f.reading_count), 2) AS avg_reading_count
FROM fact_air_quality f
JOIN dim_station st ON st.station_key = f.station_key
JOIN dim_city c ON c.city_key = st.city_key
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key
JOIN dim_date d ON d.date_key = f.date_key
GROUP BY st.station_key, st.station_name, c.city_name, st.station_type, st.zone_type, p.pollutant_code;

SELECT table_name FROM information_schema.views WHERE table_schema = 'air_dw';
