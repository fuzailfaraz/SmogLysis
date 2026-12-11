-- STEP 1 | STAGING DATABASE: one landing table per source, loaded with minimal change.
USE air_stg;

CREATE TABLE IF NOT EXISTS etl_log (
  run_id BIGINT AUTO_INCREMENT PRIMARY KEY, run_ts TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  step VARCHAR(30), source VARCHAR(60), rows_read BIGINT, rows_loaded BIGINT, rows_rejected BIGINT, note VARCHAR(255));

CREATE TABLE IF NOT EXISTS dq_rejects (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, run_ts TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  source VARCHAR(30), reason VARCHAR(40), location_id BIGINT, parameter VARCHAR(20), ts_utc DATETIME, value DOUBLE,
  KEY ix_reason (reason));

-- OpenAQ hourly (includes US Embassy monitors; see provider)
CREATE TABLE IF NOT EXISTS stg_openaq (
  location_id BIGINT, sensor_id BIGINT, location_name VARCHAR(255), provider VARCHAR(100), is_monitor TINYINT,
  lat DOUBLE, lon DOUBLE, parameter VARCHAR(20), unit VARCHAR(20), ts_utc DATETIME, value DOUBLE,
  observed_count INT, expected_count INT, loaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY ix_loc (location_id, parameter, ts_utc));

-- Open-Meteo hourly, already in Asia/Karachi local time
CREATE TABLE IF NOT EXISTS stg_weather (
  city_name VARCHAR(40), ts_local DATETIME, temperature_2m DOUBLE, relative_humidity_2m DOUBLE, dew_point_2m DOUBLE,
  precipitation DOUBLE, pressure_msl DOUBLE, wind_speed_10m DOUBLE, wind_direction_10m DOUBLE, cloud_cover DOUBLE,
  KEY ix_city_ts (city_name, ts_local));

-- NASA FIRMS (VIIRS) hotspots
CREATE TABLE IF NOT EXISTS stg_fire (
  latitude DOUBLE, longitude DOUBLE, bright_ti4 DOUBLE, acq_date DATE, acq_time VARCHAR(6),
  satellite VARCHAR(10), confidence VARCHAR(10), frp DOUBLE, daynight CHAR(1), KEY ix_date (acq_date));

-- Hand-built calendar (Ramadan, Eid, holidays, smog emergencies...)
CREATE TABLE IF NOT EXISTS stg_calendar (
  event_name VARCHAR(150), event_type VARCHAR(30), start_date DATE, end_date DATE, source_link VARCHAR(500));

-- TrendDetector satellite-modelled monthly CSV (adjust columns to your file)
CREATE TABLE IF NOT EXISTS stg_satellite (
  city VARCHAR(40), year SMALLINT, month TINYINT, pm25 DOUBLE, aod DOUBLE, no2 DOUBLE, rain_mm DOUBLE,
  pollution_index DOUBLE);

SHOW TABLES;
