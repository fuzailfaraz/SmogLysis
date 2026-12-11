-- STEP 6 | LOAD FACTS (surrogate-key lookups, AQI, exceedance flags, daily aggregate, weather flags, fire counts)
-- Idempotent: every insert is an upsert on the fact's primary key.
USE air_dw;
SET SESSION sort_buffer_size = 33554432;
SET SESSION tmp_table_size = 536870912;
SET SESSION max_heap_table_size = 536870912;
SET SESSION net_read_timeout = 600;
SET SESSION net_write_timeout = 600;
SET foreign_key_checks = 0; SET unique_checks = 0;   -- faster bulk load; restored at the end

-- 6.1 Fact_Air_Quality (station x pollutant x hour), chunked into 16 station_key buckets to stay within buffer pool limits
DROP PROCEDURE IF EXISTS sp_load_fact_air_quality;
DELIMITER $$
CREATE PROCEDURE sp_load_fact_air_quality()
BEGIN
  DECLARE b INT DEFAULT 0;
  WHILE b < 16 DO
    INSERT INTO fact_air_quality (station_key, pollutant_key, date_key, hour_key, concentration, aqi, category_key,
                                  reading_count, expected_count, is_interpolated, exceeds_neqs, exceeds_who)
    SELECT q.station_key, q.pollutant_key, CAST(DATE_FORMAT(q.ts_local, '%Y%m%d') AS UNSIGNED), HOUR(q.ts_local),
           q.value, q.aqi, c.category_key, q.reading_count, q.expected_count, q.is_interpolated,
           q.value > q.neqs_24h,   -- hourly value vs 24h limit = informational only; official exceedance DAYS are in the daily fact
           q.value > q.who_24h
    FROM (
      SELECT a.ts_local, a.value, a.reading_count, a.expected_count, a.is_interpolated,
             st.station_key, p.pollutant_key, p.neqs_24h, p.who_24h,
             ROUND((b.i_high - b.i_low) / (b.c_high - b.c_low) * (TRUNCATE(a.value, b.trunc_digits) - b.c_low) + b.i_low) AS aqi
      FROM (SELECT station_key, CAST(source_station_id AS UNSIGNED) AS loc_id
            FROM dim_station
            WHERE MOD(station_key, 16) = b AND source_station_id REGEXP '^[0-9]+$') st
      JOIN air_stg.air_clean a ON a.location_id = st.loc_id
      JOIN dim_pollutant p  ON p.pollutant_code = a.parameter
      LEFT JOIN ref_aqi_breakpoint b ON b.pollutant_key = p.pollutant_key
            AND (TRUNCATE(a.value, b.trunc_digits) BETWEEN b.c_low AND b.c_high
                 OR (b.i_high = 500 AND TRUNCATE(a.value, b.trunc_digits) > b.c_high))) q
    LEFT JOIN dim_aqi_category c ON (q.aqi BETWEEN c.min_aqi AND c.max_aqi) OR (q.aqi > 500 AND c.category_key = 6)
    ON DUPLICATE KEY UPDATE concentration = VALUES(concentration), aqi = VALUES(aqi), category_key = VALUES(category_key),
      reading_count = VALUES(reading_count), expected_count = VALUES(expected_count),
      is_interpolated = VALUES(is_interpolated), exceeds_neqs = VALUES(exceeds_neqs), exceeds_who = VALUES(exceeds_who);
    COMMIT;
    SET b = b + 1;
  END WHILE;
END$$
DELIMITER ;
CALL sp_load_fact_air_quality();
DROP PROCEDURE IF EXISTS sp_load_fact_air_quality;

-- 6.2 Fact_Air_Quality_Daily (city x pollutant x station_type x day).
--     A day is complete only with >= 18 of 24 hours; exceedance DAYS use the daily mean vs the 24h limit.
INSERT INTO fact_air_quality_daily (city_key, pollutant_key, station_type, date_key, avg_conc, max_conc, min_conc,
    hours_over_neqs, hours_over_who, valid_hours, station_count, is_complete, daily_aqi, category_key,
    exceeds_neqs_day, exceeds_who_day)
SELECT q.city_key, q.pollutant_key, q.station_type, q.date_key, q.avg_conc, q.max_conc, q.min_conc,
       q.h_neqs, q.h_who, q.valid_hours, q.station_count, q.valid_hours >= 18, q.aqi, c.category_key,
       q.valid_hours >= 18 AND q.avg_conc > q.neqs_24h, q.valid_hours >= 18 AND q.avg_conc > q.who_24h
FROM (
  SELECT d.*, p.neqs_24h, p.who_24h,
         ROUND((b.i_high - b.i_low) / (b.c_high - b.c_low) * (TRUNCATE(d.avg_conc, b.trunc_digits) - b.c_low) + b.i_low) AS aqi
  FROM (SELECT st.city_key, f.pollutant_key, st.station_type, f.date_key,
               AVG(f.concentration) AS avg_conc, MAX(f.concentration) AS max_conc, MIN(f.concentration) AS min_conc,
               SUM(f.exceeds_neqs) AS h_neqs, SUM(f.exceeds_who) AS h_who,
               COUNT(DISTINCT f.hour_key) AS valid_hours, COUNT(DISTINCT f.station_key) AS station_count
        FROM fact_air_quality f JOIN dim_station st ON st.station_key = f.station_key
        GROUP BY st.city_key, f.pollutant_key, st.station_type, f.date_key) d
  JOIN dim_pollutant p ON p.pollutant_key = d.pollutant_key
  LEFT JOIN ref_aqi_breakpoint b ON b.pollutant_key = d.pollutant_key
        AND (TRUNCATE(d.avg_conc, b.trunc_digits) BETWEEN b.c_low AND b.c_high
             OR (b.i_high = 500 AND TRUNCATE(d.avg_conc, b.trunc_digits) > b.c_high))) q
LEFT JOIN dim_aqi_category c ON (q.aqi BETWEEN c.min_aqi AND c.max_aqi) OR (q.aqi > 500 AND c.category_key = 6)
ON DUPLICATE KEY UPDATE avg_conc = VALUES(avg_conc), max_conc = VALUES(max_conc), min_conc = VALUES(min_conc),
  hours_over_neqs = VALUES(hours_over_neqs), hours_over_who = VALUES(hours_over_who), valid_hours = VALUES(valid_hours),
  station_count = VALUES(station_count), is_complete = VALUES(is_complete), daily_aqi = VALUES(daily_aqi),
  category_key = VALUES(category_key), exceeds_neqs_day = VALUES(exceeds_neqs_day), exceeds_who_day = VALUES(exceeds_who_day);

-- 6.3 Fact_Weather_Hourly. Rules (copy into the report):
--   Is_Foggy: humidity >= 90 AND (temp - dew point) <= 2 C AND wind <= 10 km/h   (visibility is not in the ERA5 archive)
--   Is_Rainy: precipitation >= 0.1 mm
--   Is_Inversion_Proxy: hour 22..09 AND temp <= 10 C AND wind <= 5 km/h
INSERT INTO fact_weather_hourly (city_key, date_key, hour_key, temperature, humidity, dew_point, wind_speed,
    wind_direction, rain_mm, pressure, cloud_cover, is_foggy, is_rainy, is_inversion_proxy)
SELECT c.city_key, CAST(DATE_FORMAT(w.ts_local, '%Y%m%d') AS UNSIGNED), HOUR(w.ts_local),
       w.temperature_2m, w.relative_humidity_2m, w.dew_point_2m, w.wind_speed_10m, w.wind_direction_10m,
       w.precipitation, w.pressure_msl, w.cloud_cover,
       (w.relative_humidity_2m >= 90 AND (w.temperature_2m - w.dew_point_2m) <= 2 AND w.wind_speed_10m <= 10),
       (w.precipitation >= 0.1),
       ((HOUR(w.ts_local) >= 22 OR HOUR(w.ts_local) <= 9) AND w.temperature_2m <= 10 AND w.wind_speed_10m <= 5)
FROM air_stg.stg_weather w JOIN dim_city c ON c.city_name = w.city_name
ON DUPLICATE KEY UPDATE temperature = VALUES(temperature), humidity = VALUES(humidity), dew_point = VALUES(dew_point),
  wind_speed = VALUES(wind_speed), wind_direction = VALUES(wind_direction), rain_mm = VALUES(rain_mm),
  pressure = VALUES(pressure), cloud_cover = VALUES(cloud_cover), is_foggy = VALUES(is_foggy),
  is_rainy = VALUES(is_rainy), is_inversion_proxy = VALUES(is_inversion_proxy);

-- 6.4 Fact_Fire_Daily
INSERT INTO fact_fire_daily (region_key, date_key, hotspot_count, avg_frp, high_confidence_count)
SELECT r.region_key, CAST(DATE_FORMAT(f.acq_date, '%Y%m%d') AS UNSIGNED), COUNT(*), AVG(f.frp),
       SUM(LOWER(f.confidence) IN ('h', 'high'))
FROM air_stg.stg_fire f
JOIN dim_fire_region r ON f.latitude BETWEEN r.min_lat AND r.max_lat
                      AND f.longitude >= r.min_lon
                      AND (f.longitude < r.max_lon OR (r.region_name = 'Punjab_Haryana_IN' AND f.longitude = r.max_lon))
GROUP BY r.region_key, f.acq_date
ON DUPLICATE KEY UPDATE hotspot_count = VALUES(hotspot_count), avg_frp = VALUES(avg_frp),
  high_confidence_count = VALUES(high_confidence_count);

-- 6.5 Fact_Satellite_Monthly (modelled data, separate from sensors)
INSERT INTO fact_satellite_monthly (city_key, year, month, date_key, pm25, aod, no2, rain_mm, pollution_index)
SELECT c.city_key, s.year, s.month, (s.year * 10000) + (s.month * 100) + 1, s.pm25, s.aod, s.no2, s.rain_mm, s.pollution_index
FROM air_stg.stg_satellite s JOIN dim_city c ON c.city_name = s.city
ON DUPLICATE KEY UPDATE date_key = VALUES(date_key), pm25 = VALUES(pm25), aod = VALUES(aod), no2 = VALUES(no2),
  rain_mm = VALUES(rain_mm), pollution_index = VALUES(pollution_index);

SET unique_checks = 1; SET foreign_key_checks = 1;

-- ===================== VALIDATION =====================
-- 6.6 Row counts into the ETL log
INSERT INTO air_stg.etl_log (step, source, rows_loaded)
SELECT 'fact load', 'fact_air_quality', COUNT(*) FROM fact_air_quality UNION ALL
SELECT 'fact load', 'fact_air_quality_daily', COUNT(*) FROM fact_air_quality_daily UNION ALL
SELECT 'fact load', 'fact_weather_hourly', COUNT(*) FROM fact_weather_hourly UNION ALL
SELECT 'fact load', 'fact_fire_daily', COUNT(*) FROM fact_fire_daily UNION ALL
SELECT 'fact load', 'fact_satellite_monthly', COUNT(*) FROM fact_satellite_monthly;

-- 6.7 Reconciliation: cleaned hours that did NOT reach the fact (unmapped station/pollutant) - should be small
SELECT 'air_clean rows' AS check_name, COUNT(*) AS n FROM air_stg.air_clean
UNION ALL SELECT 'fact_air_quality rows', COUNT(*) FROM fact_air_quality
UNION ALL SELECT 'air_clean rows with no station', COUNT(*) FROM air_stg.air_clean a
          LEFT JOIN dim_station st ON st.source_station_id = CAST(a.location_id AS CHAR) WHERE st.station_key IS NULL
UNION ALL SELECT 'air_clean rows with no pollutant', COUNT(*) FROM air_stg.air_clean a
          LEFT JOIN dim_pollutant p ON p.pollutant_code = a.parameter WHERE p.pollutant_key IS NULL;

-- 6.8 Integrity checks (all should return 0)
SELECT 'daily rows with NULL aqi' AS check_name, COUNT(*) AS n FROM fact_air_quality_daily WHERE avg_conc IS NOT NULL AND daily_aqi IS NULL
UNION ALL SELECT 'negative concentrations', COUNT(*) FROM fact_air_quality WHERE concentration < 0
UNION ALL SELECT 'interpolated with reading_count > 0', COUNT(*) FROM fact_air_quality WHERE is_interpolated = 1 AND reading_count > 0
UNION ALL SELECT 'weather rows with no air city', COUNT(*) FROM fact_weather_hourly w
          WHERE NOT EXISTS (SELECT 1 FROM dim_station s WHERE s.city_key = w.city_key);

SELECT * FROM air_stg.etl_log ORDER BY run_id DESC LIMIT 20;
