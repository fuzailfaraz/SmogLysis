-- STEP 8 | OLAP OPERATIONS on the star schema (demo script: run each block, screenshot the results).
-- Hierarchies:  TIME  hour -> day -> month -> season/quarter -> year      GEOGRAPHY  station -> city -> province
USE air_dw;

-- =====================================================================
-- 8.1 ROLL-UP  (aggregate up the hierarchy; WITH ROLLUP adds subtotal + grand-total rows)
--     city -> year -> season;  GROUPING() = 1 marks a subtotal row.
-- =====================================================================
SELECT IF(GROUPING(c.city_name), '** ALL CITIES **', c.city_name)         AS city,
       IF(GROUPING(d.year), '** ALL YEARS **', CAST(d.year AS CHAR))     AS yr,
       IF(GROUPING(d.season), '** ALL SEASONS **', d.season)              AS season,
       ROUND(AVG(f.avg_conc), 1) AS pm25_avg, COUNT(*) AS city_days
FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key
JOIN dim_date d ON d.date_key = f.date_key
WHERE f.is_complete = 1 AND f.station_type = 'Reference'
GROUP BY c.city_name, d.year, d.season WITH ROLLUP;

-- Roll-up hour -> day -> month -> season for one city (Lahore, Reference only): coarser each time
SELECT 'hour of day' AS level, t.hour_key AS bucket, ROUND(AVG(f.concentration), 1) AS pm25
FROM fact_air_quality f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_station st ON st.station_key = f.station_key AND st.station_type = 'Reference'
JOIN dim_city c ON c.city_key = st.city_key AND c.city_name = 'Lahore'
JOIN dim_time t ON t.hour_key = f.hour_key GROUP BY t.hour_key
UNION ALL
SELECT 'month', d.month, ROUND(AVG(f.avg_conc), 1)
FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key AND c.city_name = 'Lahore'
JOIN dim_date d ON d.date_key = f.date_key WHERE f.is_complete = 1 AND f.station_type = 'Reference' GROUP BY d.month
UNION ALL
SELECT CONCAT('season:', d.season), 0, ROUND(AVG(f.avg_conc), 1)
FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key AND c.city_name = 'Lahore'
JOIN dim_date d ON d.date_key = f.date_key WHERE f.is_complete = 1 AND f.station_type = 'Reference' GROUP BY d.season;

-- =====================================================================
-- 8.2 DRILL-DOWN (the reverse: same measure, one level finer each step). Edit @city / @yr.
--     Reference vs Low-cost kept separated by station_type.
-- =====================================================================
SET @city = 'Lahore', @yr = 2024, @mon = 12, @day = '2024-12-10';

-- level 1: year (separated by station_type)
SELECT f.station_type, d.year, ROUND(AVG(f.avg_conc), 1) AS pm25 FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key AND c.city_name = @city
JOIN dim_date d ON d.date_key = f.date_key WHERE f.is_complete = 1 GROUP BY f.station_type, d.year ORDER BY f.station_type, d.year;

-- level 2: months of that year (separated by station_type)
SELECT f.station_type, d.month, d.month_name, ROUND(AVG(f.avg_conc), 1) AS pm25 FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key AND c.city_name = @city
JOIN dim_date d ON d.date_key = f.date_key AND d.year = @yr WHERE f.is_complete = 1 GROUP BY f.station_type, d.month, d.month_name ORDER BY f.station_type, d.month;

-- level 3: days of that month (separated by station_type)
SELECT f.station_type, d.full_date, d.day_of_week, ROUND(AVG(f.avg_conc), 1) AS pm25, MAX(f.daily_aqi) AS aqi FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key AND c.city_name = @city
JOIN dim_date d ON d.date_key = f.date_key AND d.year = @yr AND d.month = @mon WHERE f.is_complete = 1
GROUP BY f.station_type, d.full_date, d.day_of_week ORDER BY f.station_type, d.full_date;

-- level 4: hours of that day (finest grain) with the station that reported them
SELECT st.station_type, t.hour_label, t.day_part, st.station_name, ROUND(f.concentration, 1) AS pm25, f.aqi, k.category_name, f.is_interpolated
FROM fact_air_quality f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_station st ON st.station_key = f.station_key JOIN dim_city c ON c.city_key = st.city_key AND c.city_name = @city
JOIN dim_date d ON d.date_key = f.date_key AND d.full_date = @day
JOIN dim_time t ON t.hour_key = f.hour_key LEFT JOIN dim_aqi_category k ON k.category_key = f.category_key
ORDER BY st.station_type, st.station_name, t.hour_key;

-- =====================================================================
-- 8.3 SLICE (fix ONE dimension member, keep the rest of the cube)
-- =====================================================================
-- Slice: city = Lahore  ->  year x month matrix of PM2.5 (Reference vs Low-cost kept separated)
SELECT f.station_type, d.year,
       ROUND(AVG(CASE WHEN d.month = 1 THEN f.avg_conc END), 1) AS jan, ROUND(AVG(CASE WHEN d.month = 2 THEN f.avg_conc END), 1) AS feb,
       ROUND(AVG(CASE WHEN d.month = 3 THEN f.avg_conc END), 1) AS mar, ROUND(AVG(CASE WHEN d.month = 4 THEN f.avg_conc END), 1) AS apr,
       ROUND(AVG(CASE WHEN d.month = 5 THEN f.avg_conc END), 1) AS may, ROUND(AVG(CASE WHEN d.month = 6 THEN f.avg_conc END), 1) AS jun,
       ROUND(AVG(CASE WHEN d.month = 7 THEN f.avg_conc END), 1) AS jul, ROUND(AVG(CASE WHEN d.month = 8 THEN f.avg_conc END), 1) AS aug,
       ROUND(AVG(CASE WHEN d.month = 9 THEN f.avg_conc END), 1) AS sep, ROUND(AVG(CASE WHEN d.month = 10 THEN f.avg_conc END), 1) AS oct,
       ROUND(AVG(CASE WHEN d.month = 11 THEN f.avg_conc END), 1) AS nov, ROUND(AVG(CASE WHEN d.month = 12 THEN f.avg_conc END), 1) AS `dec`
FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key AND c.city_name = 'Lahore'          -- <- the slice
JOIN dim_date d ON d.date_key = f.date_key WHERE f.is_complete = 1 GROUP BY f.station_type, d.year ORDER BY f.station_type, d.year;

-- Slice: season = Winter -> city ranking
SELECT c.city_name, ROUND(AVG(f.avg_conc), 1) AS winter_pm25 FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key JOIN dim_date d ON d.date_key = f.date_key AND d.season = 'Winter'   -- <- the slice
WHERE f.is_complete = 1 AND f.station_type = 'Reference' GROUP BY c.city_name ORDER BY winter_pm25 DESC;

-- =====================================================================
-- 8.4 DICE (restrict SEVERAL dimensions at once = a sub-cube)
-- =====================================================================
SELECT c.city_name, d.year, d.month_name, ROUND(AVG(f.avg_conc), 1) AS pm25,
       SUM(f.exceeds_who_day) AS days_over_who, SUM(f.exceeds_neqs_day) AS days_over_neqs
FROM fact_air_quality_daily f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_city c ON c.city_key = f.city_key AND c.city_name IN ('Lahore', 'Islamabad', 'Rawalpindi')   -- dimension 1
JOIN dim_date d ON d.date_key = f.date_key AND d.year BETWEEN 2023 AND 2025 AND d.is_smog_season = 1  -- dimension 2 + 3
WHERE f.is_complete = 1 AND f.station_type = 'Reference'                                              -- dimension 4
GROUP BY c.city_name, d.year, d.month, d.month_name ORDER BY c.city_name, d.year, d.month;

-- =====================================================================
-- 8.5 PIVOT (rotate a dimension into columns)
-- =====================================================================
-- cities x seasons
SELECT city_name,
       ROUND(AVG(CASE WHEN season = 'Winter' THEN pm25_avg END), 1) AS winter, ROUND(AVG(CASE WHEN season = 'Spring' THEN pm25_avg END), 1) AS spring,
       ROUND(AVG(CASE WHEN season = 'Summer' THEN pm25_avg END), 1) AS summer, ROUND(AVG(CASE WHEN season = 'Autumn' THEN pm25_avg END), 1) AS autumn
FROM vw_pm25_daily WHERE station_type = 'Reference' GROUP BY city_name ORDER BY winter DESC;

-- cities x day part (peak-hour question B1)
SELECT city_name,
       ROUND(AVG(CASE WHEN day_part = 'Morning rush' THEN pm25_avg END), 1) AS morning_rush, ROUND(AVG(CASE WHEN day_part = 'Daytime' THEN pm25_avg END), 1) AS daytime,
       ROUND(AVG(CASE WHEN day_part = 'Evening' THEN pm25_avg END), 1) AS evening, ROUND(AVG(CASE WHEN day_part = 'Late night' THEN pm25_avg END), 1) AS late_night
FROM vw_city_hourly_profile WHERE station_type = 'Reference' GROUP BY city_name;

-- =====================================================================
-- 8.6 DRILL-ACROSS (join TWO fact tables through conformed dimensions)
-- =====================================================================
-- air quality x weather (shared: city_key, date_key). Correlation of PM2.5 with temperature, wind, humidity per city.
SELECT city_name,
       ROUND((AVG(pm25_avg * avg_temp) - AVG(pm25_avg) * AVG(avg_temp)) / NULLIF(STDDEV_POP(pm25_avg) * STDDEV_POP(avg_temp), 0), 3) AS corr_temp,
       ROUND((AVG(pm25_avg * avg_wind) - AVG(pm25_avg) * AVG(avg_wind)) / NULLIF(STDDEV_POP(pm25_avg) * STDDEV_POP(avg_wind), 0), 3) AS corr_wind,
       ROUND((AVG(pm25_avg * avg_humidity) - AVG(pm25_avg) * AVG(avg_humidity)) / NULLIF(STDDEV_POP(pm25_avg) * STDDEV_POP(avg_humidity), 0), 3) AS corr_humidity,
       COUNT(*) AS days
FROM vw_weather_air_daily GROUP BY city_name;

-- air quality x fire (shared: date_key). Correlation of PM2.5 with Punjab fires lagged 0..3 days.
SELECT city_name,
       ROUND((AVG(pm25_avg * hotspots) - AVG(pm25_avg) * AVG(hotspots)) / NULLIF(STDDEV_POP(pm25_avg) * STDDEV_POP(hotspots), 0), 3) AS lag0,
       ROUND((AVG(pm25_avg * hotspots_lag1) - AVG(pm25_avg) * AVG(hotspots_lag1)) / NULLIF(STDDEV_POP(pm25_avg) * STDDEV_POP(hotspots_lag1), 0), 3) AS lag1,
       ROUND((AVG(pm25_avg * hotspots_lag2) - AVG(pm25_avg) * AVG(hotspots_lag2)) / NULLIF(STDDEV_POP(pm25_avg) * STDDEV_POP(hotspots_lag2), 0), 3) AS lag2,
       ROUND((AVG(pm25_avg * hotspots_lag3) - AVG(pm25_avg) * AVG(hotspots_lag3)) / NULLIF(STDDEV_POP(pm25_avg) * STDDEV_POP(hotspots_lag3), 0), 3) AS lag3
FROM vw_fire_lag
WHERE pm25_avg IS NOT NULL AND hotspots_lag3 IS NOT NULL AND MONTH(full_date) IN (10, 11, 12) GROUP BY city_name;   -- stubble season only

-- =====================================================================
-- 8.7 CUBE (all combinations of city x season). MySQL has ROLLUP but no CUBE -> emulate with UNION ALL.
-- =====================================================================
SELECT city_name AS city, season, pm25 FROM (
  SELECT city_name, season, ROUND(AVG(pm25_avg), 1) AS pm25 FROM vw_pm25_daily WHERE station_type = 'Reference' GROUP BY city_name, season
  UNION ALL SELECT city_name, 'ALL', ROUND(AVG(pm25_avg), 1) FROM vw_pm25_daily WHERE station_type = 'Reference' GROUP BY city_name
  UNION ALL SELECT 'ALL', season, ROUND(AVG(pm25_avg), 1) FROM vw_pm25_daily WHERE station_type = 'Reference' GROUP BY season
  UNION ALL SELECT 'ALL', 'ALL', ROUND(AVG(pm25_avg), 1) FROM vw_pm25_daily WHERE station_type = 'Reference') cube_result
ORDER BY city = 'ALL', city, season = 'ALL', season;

-- =====================================================================
-- 8.8 WINDOW / RANKING OPERATIONS
-- =====================================================================
-- Rank the cities each year by days at Unhealthy or worse (question A2)
SELECT year, city_name, unhealthy_days, RANK() OVER (PARTITION BY year ORDER BY unhealthy_days DESC) AS city_rank FROM (
  SELECT year, city_name, SUM(is_unhealthy_or_worse) AS unhealthy_days FROM vw_city_pm25_daily GROUP BY year, city_name) t
ORDER BY year, city_rank;

-- Year-over-year change (question B3)
SELECT city_name, year, pm25, ROUND(pm25 - LAG(pm25) OVER (PARTITION BY city_name ORDER BY year), 1) AS change_vs_prev_year FROM (
  SELECT city_name, year, ROUND(AVG(pm25_avg), 1) AS pm25 FROM vw_city_pm25_daily GROUP BY city_name, year) y ORDER BY city_name, year;

-- 7-day moving average (smooths the daily series for the dashboard)
SELECT city_name, full_date, pm25_avg,
       ROUND(AVG(pm25_avg) OVER (PARTITION BY city_name ORDER BY full_date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 1) AS ma7
FROM vw_city_pm25_daily WHERE city_name = 'Lahore' ORDER BY full_date;

-- Longest smog episode per city (question B6)
SELECT * FROM vw_longest_episode ORDER BY days DESC;

-- =====================================================================
-- 8.9 ANSWERS TO SELECTED BI QUESTIONS (evidence queries for the report)
-- =====================================================================
-- B4: smog season (Oct-Jan) vs rest of year
SELECT city_name, ROUND(AVG(CASE WHEN is_smog_season = 1 THEN pm25_avg END), 1) AS smog_season,
       ROUND(AVG(CASE WHEN is_smog_season = 0 THEN pm25_avg END), 1) AS rest_of_year,
       ROUND(AVG(CASE WHEN is_smog_season = 1 THEN pm25_avg END) / AVG(CASE WHEN is_smog_season = 0 THEN pm25_avg END), 2) AS ratio
FROM vw_city_pm25_daily GROUP BY city_name;

-- B5: weekend vs weekday
SELECT city_name, ROUND(AVG(CASE WHEN is_weekend = 1 THEN pm25_avg END), 1) AS weekend,
       ROUND(AVG(CASE WHEN is_weekend = 0 THEN pm25_avg END), 1) AS weekday FROM vw_city_pm25_daily GROUP BY city_name;

-- C3: does rain reduce PM2.5? change from previous day to a rainy day vs to a dry day (consecutive calendar days only)
SELECT city_name, CASE WHEN rain_mm >= 1 THEN 'rain >= 1 mm' ELSE 'dry' END AS day_type,
       ROUND(AVG(pm25_avg - prev_pm25), 1) AS avg_change_vs_previous_day, COUNT(*) AS days FROM (
  SELECT city_name, full_date, pm25_avg, rain_mm,
         LAG(pm25_avg) OVER (PARTITION BY city_name ORDER BY full_date) AS prev_pm25,
         LAG(full_date) OVER (PARTITION BY city_name ORDER BY full_date) AS prev_date
  FROM vw_weather_air_daily) x WHERE prev_pm25 IS NOT NULL AND DATEDIFF(full_date, prev_date) = 1 GROUP BY city_name, day_type;

-- C4: foggy / inversion days vs normal days
SELECT city_name, ROUND(AVG(CASE WHEN foggy_hours >= 3 THEN pm25_avg END), 1) AS foggy_days,
       ROUND(AVG(CASE WHEN inversion_hours >= 3 THEN pm25_avg END), 1) AS inversion_days,
       ROUND(AVG(CASE WHEN foggy_hours < 3 AND inversion_hours < 3 THEN pm25_avg END), 1) AS other_days
FROM vw_weather_air_daily GROUP BY city_name;

-- F1: days per year above NEQS and above the stricter WHO guideline
SELECT city_name, year, SUM(exceeds_neqs_day) AS days_over_neqs, SUM(exceeds_who_day) AS days_over_who, COUNT(*) AS valid_days
FROM vw_city_pm25_daily GROUP BY city_name, year ORDER BY city_name, year;

-- F2: how many times the WHO limit is the average winter PM2.5
SELECT v.city_name, ROUND(AVG(v.pm25_avg), 1) AS winter_pm25, ROUND(AVG(v.pm25_avg) / p.who_24h, 1) AS times_who_limit
FROM vw_city_pm25_daily v JOIN dim_pollutant p ON p.pollutant_code = 'pm25' WHERE v.season = 'Winter' GROUP BY v.city_name, p.who_24h;

-- F3: percentage of hours that are safe for outdoor exercise (Good or Moderate), measured hours only
SELECT c.city_name, d.year, ROUND(100 * AVG(k.is_safe_for_outdoor_exercise), 1) AS pct_safe_hours
FROM fact_air_quality f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_station st ON st.station_key = f.station_key JOIN dim_city c ON c.city_key = st.city_key
JOIN dim_date d ON d.date_key = f.date_key JOIN dim_aqi_category k ON k.category_key = f.category_key
WHERE f.is_interpolated = 0 AND st.station_type = 'Reference' GROUP BY c.city_name, d.year ORDER BY c.city_name, d.year;

-- F4: school advisory days (very unhealthy or worse)
SELECT city_name, full_date, ROUND(pm25_avg, 1) AS pm25, category_name FROM vw_city_pm25_daily
WHERE daily_aqi >= 201 ORDER BY city_name, full_date;

-- F5: most frequent AQI category per city
SELECT city_name, category_name, days FROM (
  SELECT city_name, category_name, COUNT(*) AS days, RANK() OVER (PARTITION BY city_name ORDER BY COUNT(*) DESC) AS rk
  FROM vw_city_pm25_daily GROUP BY city_name, category_name) t WHERE rk = 1;

-- A3: which station records the highest PM2.5 inside Lahore / Islamabad / Rawalpindi (Reference vs Low-cost kept apart)
SELECT c.city_name, st.station_name, st.station_type, ROUND(AVG(f.concentration), 1) AS pm25_avg, COUNT(*) AS hours
FROM fact_air_quality f
JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
JOIN dim_station st ON st.station_key = f.station_key JOIN dim_city c ON c.city_key = st.city_key
WHERE c.city_name IN ('Lahore', 'Islamabad', 'Rawalpindi') AND f.is_interpolated = 0
GROUP BY c.city_name, st.station_name, st.station_type ORDER BY c.city_name, st.station_type, pm25_avg DESC;

-- A5: province trend (average PM2.5 per province per year)
SELECT province, year, ROUND(AVG(pm25_avg), 1) AS pm25 FROM vw_city_pm25_daily GROUP BY province, year ORDER BY province, year;
