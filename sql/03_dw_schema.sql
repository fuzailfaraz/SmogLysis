-- STEP 3 | DATA WAREHOUSE: star schema (dimensions, facts) + seed data
USE air_dw;
SET SESSION cte_max_recursion_depth = 20000;

-- ===================== DIMENSIONS =====================
CREATE TABLE IF NOT EXISTS dim_date (
  date_key INT PRIMARY KEY,                       -- yyyymmdd
  full_date DATE NOT NULL UNIQUE, day TINYINT, month TINYINT, month_name VARCHAR(12), quarter TINYINT, year SMALLINT,
  day_of_week VARCHAR(10), is_weekend TINYINT(1), season VARCHAR(10),
  is_smog_season TINYINT(1), is_stubble_period TINYINT(1),
  is_public_holiday TINYINT(1) DEFAULT 0, is_ramadan TINYINT(1) DEFAULT 0, is_eid TINYINT(1) DEFAULT 0,
  is_muharram TINYINT(1) DEFAULT 0, is_smog_emergency TINYINT(1) DEFAULT 0, is_road_closure_or_event TINYINT(1) DEFAULT 0);

CREATE TABLE IF NOT EXISTS dim_time (
  hour_key TINYINT PRIMARY KEY, hour_label CHAR(5), day_part VARCHAR(15));

CREATE TABLE IF NOT EXISTS dim_city (
  city_key INT AUTO_INCREMENT PRIMARY KEY, city_name VARCHAR(40) NOT NULL UNIQUE, province VARCHAR(40),
  latitude DOUBLE, longitude DOUBLE, is_core_city TINYINT(1), twin_city_group VARCHAR(20));

CREATE TABLE IF NOT EXISTS dim_station (
  station_key INT AUTO_INCREMENT PRIMARY KEY, source_station_id VARCHAR(50) NOT NULL, station_name VARCHAR(255),
  city_key INT NOT NULL, data_source VARCHAR(100) NOT NULL,
  station_type ENUM('Reference','Low-cost') NOT NULL,       -- enum order: Reference sorts first
  zone_type VARCHAR(30) DEFAULT 'Unknown',                  -- tag by hand: residential/industrial/brick-kiln/traffic/mixed
  latitude DOUBLE, longitude DOUBLE, first_reading_date DATE,
  UNIQUE KEY uq_station (source_station_id, data_source),
  CONSTRAINT fk_station_city FOREIGN KEY (city_key) REFERENCES dim_city (city_key));

CREATE TABLE IF NOT EXISTS dim_pollutant (
  pollutant_key INT AUTO_INCREMENT PRIMARY KEY, pollutant_code VARCHAR(10) NOT NULL UNIQUE, pollutant_name VARCHAR(20),
  unit VARCHAR(10), neqs_24h DECIMAL(8,2), who_24h DECIMAL(8,2), neqs_annual DECIMAL(8,2), who_annual DECIMAL(8,2));

CREATE TABLE IF NOT EXISTS dim_aqi_category (
  category_key TINYINT PRIMARY KEY, category_name VARCHAR(40), min_aqi INT, max_aqi INT, health_message VARCHAR(200),
  is_unhealthy_or_worse TINYINT(1), is_safe_for_outdoor_exercise TINYINT(1));

CREATE TABLE IF NOT EXISTS ref_aqi_breakpoint (
  pollutant_key INT NOT NULL, c_low DECIMAL(8,1), c_high DECIMAL(8,1), i_low INT, i_high INT, trunc_digits TINYINT,
  PRIMARY KEY (pollutant_key, i_low),
  CONSTRAINT fk_bp_pol FOREIGN KEY (pollutant_key) REFERENCES dim_pollutant (pollutant_key));

CREATE TABLE IF NOT EXISTS dim_event (
  event_key INT AUTO_INCREMENT PRIMARY KEY, event_name VARCHAR(150), event_type VARCHAR(30),
  start_date DATE, end_date DATE, source_link VARCHAR(500), UNIQUE KEY uq_event (event_name, start_date));

CREATE TABLE IF NOT EXISTS bridge_date_event (
  date_key INT NOT NULL, event_key INT NOT NULL, PRIMARY KEY (date_key, event_key),
  CONSTRAINT fk_b_date FOREIGN KEY (date_key) REFERENCES dim_date (date_key),
  CONSTRAINT fk_b_event FOREIGN KEY (event_key) REFERENCES dim_event (event_key));

CREATE TABLE IF NOT EXISTS dim_fire_region (
  region_key INT AUTO_INCREMENT PRIMARY KEY, region_name VARCHAR(40) UNIQUE, country VARCHAR(20),
  min_lat DOUBLE, max_lat DOUBLE, min_lon DOUBLE, max_lon DOUBLE);

-- ===================== FACTS =====================
-- Grain: one station, one pollutant, one hour
CREATE TABLE IF NOT EXISTS fact_air_quality (
  station_key INT NOT NULL, pollutant_key INT NOT NULL, date_key INT NOT NULL, hour_key TINYINT NOT NULL,
  concentration DOUBLE, aqi INT, category_key TINYINT, reading_count INT, expected_count INT, is_interpolated TINYINT(1),
  exceeds_neqs TINYINT(1), exceeds_who TINYINT(1),
  PRIMARY KEY (station_key, pollutant_key, date_key, hour_key),
  KEY ix_faq_date (date_key), KEY ix_faq_pol_date (pollutant_key, date_key),
  CONSTRAINT fk_faq_st FOREIGN KEY (station_key) REFERENCES dim_station (station_key),
  CONSTRAINT fk_faq_pol FOREIGN KEY (pollutant_key) REFERENCES dim_pollutant (pollutant_key),
  CONSTRAINT fk_faq_date FOREIGN KEY (date_key) REFERENCES dim_date (date_key),
  CONSTRAINT fk_faq_time FOREIGN KEY (hour_key) REFERENCES dim_time (hour_key),
  CONSTRAINT fk_faq_cat FOREIGN KEY (category_key) REFERENCES dim_aqi_category (category_key));

-- Grain: one city, one hour
CREATE TABLE IF NOT EXISTS fact_weather_hourly (
  city_key INT NOT NULL, date_key INT NOT NULL, hour_key TINYINT NOT NULL,
  temperature DOUBLE, humidity DOUBLE, dew_point DOUBLE, wind_speed DOUBLE, wind_direction DOUBLE, rain_mm DOUBLE,
  pressure DOUBLE, cloud_cover DOUBLE, visibility DOUBLE, is_foggy TINYINT(1), is_rainy TINYINT(1), is_inversion_proxy TINYINT(1),
  PRIMARY KEY (city_key, date_key, hour_key), KEY ix_fw_date (date_key),
  CONSTRAINT fk_fw_city FOREIGN KEY (city_key) REFERENCES dim_city (city_key),
  CONSTRAINT fk_fw_date FOREIGN KEY (date_key) REFERENCES dim_date (date_key),
  CONSTRAINT fk_fw_time FOREIGN KEY (hour_key) REFERENCES dim_time (hour_key));

-- Grain: one fire region, one day
CREATE TABLE IF NOT EXISTS fact_fire_daily (
  region_key INT NOT NULL, date_key INT NOT NULL, hotspot_count INT, avg_frp DOUBLE, high_confidence_count INT,
  PRIMARY KEY (region_key, date_key), KEY ix_ff_date (date_key),
  CONSTRAINT fk_ff_reg FOREIGN KEY (region_key) REFERENCES dim_fire_region (region_key),
  CONSTRAINT fk_ff_date FOREIGN KEY (date_key) REFERENCES dim_date (date_key));

-- Grain: one city, one pollutant, one station type, one day (aggregate of fact_air_quality)
CREATE TABLE IF NOT EXISTS fact_air_quality_daily (
  city_key INT NOT NULL, pollutant_key INT NOT NULL, station_type ENUM('Reference','Low-cost') NOT NULL, date_key INT NOT NULL,
  avg_conc DOUBLE, max_conc DOUBLE, min_conc DOUBLE, hours_over_neqs INT, hours_over_who INT,
  valid_hours INT, station_count INT, is_complete TINYINT(1), daily_aqi INT, category_key TINYINT,
  exceeds_neqs_day TINYINT(1), exceeds_who_day TINYINT(1),
  PRIMARY KEY (city_key, pollutant_key, station_type, date_key), KEY ix_faqd_date (date_key),
  CONSTRAINT fk_fad_city FOREIGN KEY (city_key) REFERENCES dim_city (city_key),
  CONSTRAINT fk_fad_pol FOREIGN KEY (pollutant_key) REFERENCES dim_pollutant (pollutant_key),
  CONSTRAINT fk_fad_date FOREIGN KEY (date_key) REFERENCES dim_date (date_key),
  CONSTRAINT fk_fad_cat FOREIGN KEY (category_key) REFERENCES dim_aqi_category (category_key));

-- Grain: one city, one month (satellite-MODELLED data, kept apart from sensor facts)
CREATE TABLE IF NOT EXISTS fact_satellite_monthly (
  city_key INT NOT NULL, year SMALLINT NOT NULL, month TINYINT NOT NULL, date_key INT NULL,
  pm25 DOUBLE, aod DOUBLE, no2 DOUBLE, rain_mm DOUBLE, pollution_index DOUBLE,
  source_label VARCHAR(60) DEFAULT 'NASA MERRA-2/OMI/GPM modelled',
  PRIMARY KEY (city_key, year, month), KEY ix_fs_date (date_key),
  CONSTRAINT fk_fs_city FOREIGN KEY (city_key) REFERENCES dim_city (city_key),
  CONSTRAINT fk_fs_date FOREIGN KEY (date_key) REFERENCES dim_date (date_key));

-- ===================== SEED DATA =====================
-- Hours 0..23
INSERT IGNORE INTO dim_time (hour_key, hour_label, day_part)
WITH RECURSIVE h (n) AS (SELECT 0 UNION ALL SELECT n + 1 FROM h WHERE n < 23)
SELECT n, CONCAT(LPAD(n, 2, '0'), ':00'),
  CASE WHEN n BETWEEN 6 AND 9 THEN 'Morning rush' WHEN n BETWEEN 10 AND 16 THEN 'Daytime'
       WHEN n BETWEEN 17 AND 21 THEN 'Evening' ELSE 'Late night' END
FROM h;

-- Calendar 2005-2026. Season rule: Winter Dec-Feb, Spring Mar-Apr, Summer May-Sep, Autumn Oct-Nov.
-- Smog season Oct-Jan (proposal). Stubble period Oct-Nov (adjust to your FIRMS evidence). Weekend = Sat/Sun.
INSERT IGNORE INTO dim_date (date_key, full_date, day, month, month_name, quarter, year, day_of_week, is_weekend,
                             season, is_smog_season, is_stubble_period)
WITH RECURSIVE d (dt) AS (SELECT DATE('2005-01-01') UNION ALL SELECT dt + INTERVAL 1 DAY FROM d WHERE dt < '2026-12-31')
SELECT CAST(DATE_FORMAT(dt, '%Y%m%d') AS UNSIGNED), dt, DAY(dt), MONTH(dt), MONTHNAME(dt), QUARTER(dt), YEAR(dt),
  DAYNAME(dt), DAYOFWEEK(dt) IN (1, 7),
  CASE WHEN MONTH(dt) IN (12, 1, 2) THEN 'Winter' WHEN MONTH(dt) IN (3, 4) THEN 'Spring'
       WHEN MONTH(dt) BETWEEN 5 AND 9 THEN 'Summer' ELSE 'Autumn' END,
  MONTH(dt) IN (10, 11, 12, 1), MONTH(dt) IN (10, 11)
FROM d;

INSERT IGNORE INTO dim_city (city_name, province, latitude, longitude, is_core_city, twin_city_group) VALUES
 ('Islamabad','Islamabad Capital Territory',33.68,73.05,1,'Twin Cities'), ('Rawalpindi','Punjab',33.60,73.04,1,'Twin Cities'),
 ('Lahore','Punjab',31.52,74.36,1,NULL), ('Faisalabad','Punjab',31.45,73.14,1,NULL),
 ('Karachi','Sindh',24.86,67.00,1,NULL), ('Peshawar','Khyber Pakhtunkhwa',34.02,71.52,1,NULL),
 ('Multan','Punjab',30.18,71.42,0,NULL), ('Gujranwala','Punjab',32.19,74.19,0,NULL),
 ('Quetta','Balochistan',30.18,66.98,0,NULL), ('Hyderabad','Sindh',25.40,68.37,0,NULL);

-- Verified against Pakistan NEQS S.R.O. 1062(I)/2010 and WHO 2021 AQGs (see docs/STANDARDS.md).
INSERT IGNORE INTO dim_pollutant (pollutant_code, pollutant_name, unit, neqs_24h, who_24h, neqs_annual, who_annual) VALUES
 ('pm25','PM2.5','µg/m³',35,15,15,5), ('pm10','PM10','µg/m³',150,45,120,15), ('no2','NO2','µg/m³',80,25,40,10),
 ('so2','SO2','µg/m³',120,40,80,NULL), ('co','CO','µg/m³',NULL,4000,NULL,NULL), ('o3','O3','µg/m³',NULL,NULL,NULL,NULL);

INSERT IGNORE INTO dim_aqi_category VALUES
 (1,'Good',0,50,'Air quality is satisfactory.',0,1),
 (2,'Moderate',51,100,'Unusually sensitive people should reduce prolonged outdoor exertion.',0,1),
 (3,'Unhealthy for Sensitive Groups',101,150,'Sensitive groups should limit outdoor activity.',0,0),
 (4,'Unhealthy',151,200,'Everyone should reduce outdoor exertion; masks advised.',1,0),
 (5,'Very Unhealthy',201,300,'Avoid outdoor activity; schools should issue advisories.',1,0),
 (6,'Hazardous',301,500,'Stay indoors; emergency conditions.',1,0);

-- AQI breakpoints: US EPA (2024 PM2.5 revision, EPA-454/B-24-002; Hazardous upper breakpoint = 325.4 ug/m3).
INSERT IGNORE INTO ref_aqi_breakpoint (pollutant_key, c_low, c_high, i_low, i_high, trunc_digits)
SELECT p.pollutant_key, v.c_low, v.c_high, v.i_low, v.i_high, v.td
FROM (
  SELECT 'pm25' AS code, 0.0 AS c_low, 9.0 AS c_high, 0 AS i_low, 50 AS i_high, 1 AS td
  UNION ALL SELECT 'pm25', 9.1, 35.4, 51, 100, 1   UNION ALL SELECT 'pm25', 35.5, 55.4, 101, 150, 1
  UNION ALL SELECT 'pm25', 55.5, 125.4, 151, 200, 1 UNION ALL SELECT 'pm25', 125.5, 225.4, 201, 300, 1
  UNION ALL SELECT 'pm25', 225.5, 325.4, 301, 500, 1
  UNION ALL SELECT 'pm10', 0, 54, 0, 50, 0         UNION ALL SELECT 'pm10', 55, 154, 51, 100, 0
  UNION ALL SELECT 'pm10', 155, 254, 101, 150, 0   UNION ALL SELECT 'pm10', 255, 354, 151, 200, 0
  UNION ALL SELECT 'pm10', 355, 424, 201, 300, 0   UNION ALL SELECT 'pm10', 425, 604, 301, 500, 0
) v JOIN dim_pollutant p ON p.pollutant_code = v.code;

-- Fire regions: approximate non-overlapping boxes. Use polygons for border-accurate counts.
INSERT IGNORE INTO dim_fire_region (region_name, country, min_lat, max_lat, min_lon, max_lon) VALUES
 ('Punjab_PK','Pakistan',29.3,34.0,69.9,74.6), ('Punjab_Haryana_IN','India',29.0,32.6,74.6,77.0);

SELECT 'dim_date' t, COUNT(*) n FROM dim_date UNION ALL SELECT 'dim_time', COUNT(*) FROM dim_time
UNION ALL SELECT 'dim_city', COUNT(*) FROM dim_city UNION ALL SELECT 'dim_pollutant', COUNT(*) FROM dim_pollutant;
