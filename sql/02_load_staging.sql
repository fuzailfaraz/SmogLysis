-- STEP 2 | LOAD DATA INTO STAGING
-- Input: CSVs produced by `python extract.py all` in data/csv/.
-- Re-runnable: each table is truncated then reloaded, so a rerun never duplicates rows.
-- (Small tables can also be loaded with Workbench: right-click table > Table Data Import Wizard.)
USE air_stg;

-- 2.1 OpenAQ ---------------------------------------------------------------
TRUNCATE TABLE stg_openaq;
LOAD DATA LOCAL INFILE 'F:/BS DS 01/Projects/SmogLysis/data/csv/openaq_hourly.csv'
INTO TABLE stg_openaq
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(location_id, sensor_id, location_name, provider, @is_monitor, @lat, @lon, parameter, unit, ts_utc, @val, @obs, @exp)
SET is_monitor = NULLIF(@is_monitor, ''),
    lat = NULLIF(@lat, ''),
    lon = NULLIF(@lon, ''),
    value = NULLIF(@val, ''),
    observed_count = NULLIF(@obs, ''),
    expected_count = NULLIF(@exp, '');
INSERT INTO etl_log (step, source, rows_loaded) SELECT 'load', 'stg_openaq', COUNT(*) FROM stg_openaq;

-- 2.2 Weather --------------------------------------------------------------
TRUNCATE TABLE stg_weather;
LOAD DATA LOCAL INFILE 'F:/BS DS 01/Projects/SmogLysis/data/csv/weather_hourly.csv'
INTO TABLE stg_weather
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(city_name, ts_local, @t, @rh, @dp, @pr, @ps, @ws, @wd, @cc)
SET temperature_2m = NULLIF(@t, ''), relative_humidity_2m = NULLIF(@rh, ''), dew_point_2m = NULLIF(@dp, ''),
    precipitation = NULLIF(@pr, ''), pressure_msl = NULLIF(@ps, ''), wind_speed_10m = NULLIF(@ws, ''),
    wind_direction_10m = NULLIF(@wd, ''), cloud_cover = NULLIF(@cc, '');
INSERT INTO etl_log (step, source, rows_loaded) SELECT 'load', 'stg_weather', COUNT(*) FROM stg_weather;

-- 2.3 Fire hotspots --------------------------------------------------------
TRUNCATE TABLE stg_fire;
LOAD DATA LOCAL INFILE 'F:/BS DS 01/Projects/SmogLysis/data/csv/fire_hotspots.csv'
INTO TABLE stg_fire
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(@lat, @lon, @b, acq_date, acq_time, satellite, confidence, @frp, daynight)
SET latitude = NULLIF(@lat, ''), longitude = NULLIF(@lon, ''), bright_ti4 = NULLIF(@b, ''), frp = NULLIF(@frp, '');
INSERT INTO etl_log (step, source, rows_loaded) SELECT 'load', 'stg_fire', COUNT(*) FROM stg_fire;

-- 2.4 Calendar (hand-built: event_name,event_type,start_date,end_date,source_link) ---
TRUNCATE TABLE stg_calendar;
LOAD DATA LOCAL INFILE 'F:/BS DS 01/Projects/SmogLysis/data/csv/calendar.csv'
INTO TABLE stg_calendar
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(event_name, event_type, start_date, end_date, source_link);
INSERT INTO etl_log (step, source, rows_loaded) SELECT 'load', 'stg_calendar', COUNT(*) FROM stg_calendar;

-- 2.5 Satellite monthly (optional) -----------------------------------------
TRUNCATE TABLE stg_satellite;
LOAD DATA LOCAL INFILE 'F:/BS DS 01/Projects/SmogLysis/data/csv/satellite_monthly.csv'
INTO TABLE stg_satellite
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(city, @yr, @mo, @pm25, @aod, @no2, @rain, @pi)
SET year = NULLIF(@yr, ''), month = NULLIF(@mo, ''),
    pm25 = NULLIF(@pm25, ''), aod = NULLIF(@aod, ''), no2 = NULLIF(@no2, ''),
    rain_mm = NULLIF(@rain, ''), pollution_index = NULLIF(@pi, '');
INSERT INTO etl_log (step, source, rows_loaded) SELECT 'load', 'stg_satellite', COUNT(*) FROM stg_satellite;

-- 2.6 PROFILE what landed (check these before integrating) -------------------
SELECT parameter, unit, COUNT(*) AS `rows`, COUNT(DISTINCT location_id) AS stations,
       MIN(ts_utc) AS first_ts, MAX(ts_utc) AS last_ts,
       SUM(value < 0) AS negatives, SUM(value > 1000) AS over_1000, SUM(value IS NULL) AS nulls
FROM stg_openaq GROUP BY parameter, unit;

SELECT provider, SUM(is_monitor = 1) > 0 AS has_reference, COUNT(DISTINCT location_id) AS stations
FROM stg_openaq GROUP BY provider;

SELECT COUNT(*) AS total_rows,
       COUNT(*) - COUNT(DISTINCT location_id, parameter, ts_utc) AS duplicate_loc_param_hour_rows
FROM stg_openaq;

SELECT city_name, COUNT(*) AS `rows`, MIN(ts_local) AS first_ts, MAX(ts_local) AS last_ts,
       SUM(temperature_2m IS NULL OR relative_humidity_2m IS NULL OR wind_speed_10m IS NULL) AS null_rows
FROM stg_weather GROUP BY city_name;

SELECT YEAR(acq_date) AS yr, COUNT(*) AS hotspots FROM stg_fire GROUP BY yr ORDER BY yr;
SELECT event_type, COUNT(*) AS events FROM stg_calendar GROUP BY event_type ORDER BY event_type;
SELECT * FROM etl_log ORDER BY run_id DESC LIMIT 10;
