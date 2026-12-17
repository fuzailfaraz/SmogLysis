-- STEP 9 | AUTOMATED DATA-QUALITY & INTEGRITY TEST SUITE
-- Returns one row per check: (test_name, failed_count, status) where status = 'PASS' iff failed_count = 0.
USE air_dw;

SELECT test_name, failed_count, IF(failed_count = 0, 'PASS', 'FAIL') AS status
FROM (
  -- ===================== 1. ORPHAN KEY CHECKS =====================
  SELECT 1 AS ord, 'orphan_faq_station' AS test_name, COUNT(*) AS failed_count
  FROM fact_air_quality f LEFT JOIN dim_station d ON d.station_key = f.station_key WHERE d.station_key IS NULL
  UNION ALL
  SELECT 2, 'orphan_faq_pollutant', COUNT(*)
  FROM fact_air_quality f LEFT JOIN dim_pollutant d ON d.pollutant_key = f.pollutant_key WHERE d.pollutant_key IS NULL
  UNION ALL
  SELECT 3, 'orphan_faq_date', COUNT(*)
  FROM fact_air_quality f LEFT JOIN dim_date d ON d.date_key = f.date_key WHERE d.date_key IS NULL
  UNION ALL
  SELECT 4, 'orphan_faq_time', COUNT(*)
  FROM fact_air_quality f LEFT JOIN dim_time d ON d.hour_key = f.hour_key WHERE d.hour_key IS NULL
  UNION ALL
  SELECT 5, 'orphan_faq_aqi_category', COUNT(*)
  FROM fact_air_quality f LEFT JOIN dim_aqi_category d ON d.category_key = f.category_key
  WHERE f.category_key IS NOT NULL AND d.category_key IS NULL
  UNION ALL
  SELECT 6, 'orphan_faqd_dims', COUNT(*)
  FROM fact_air_quality_daily f
  LEFT JOIN dim_city c ON c.city_key = f.city_key
  LEFT JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key
  LEFT JOIN dim_date d ON d.date_key = f.date_key
  LEFT JOIN dim_aqi_category k ON k.category_key = f.category_key
  WHERE c.city_key IS NULL OR p.pollutant_key IS NULL OR d.date_key IS NULL OR (f.category_key IS NOT NULL AND k.category_key IS NULL)
  UNION ALL
  SELECT 7, 'orphan_fw_dims', COUNT(*)
  FROM fact_weather_hourly f
  LEFT JOIN dim_city c ON c.city_key = f.city_key
  LEFT JOIN dim_date d ON d.date_key = f.date_key
  LEFT JOIN dim_time t ON t.hour_key = f.hour_key
  WHERE c.city_key IS NULL OR d.date_key IS NULL OR t.hour_key IS NULL
  UNION ALL
  SELECT 8, 'orphan_ff_dims', COUNT(*)
  FROM fact_fire_daily f
  LEFT JOIN dim_fire_region r ON r.region_key = f.region_key
  LEFT JOIN dim_date d ON d.date_key = f.date_key
  WHERE r.region_key IS NULL OR d.date_key IS NULL
  UNION ALL
  SELECT 9, 'orphan_fs_dims', COUNT(*)
  FROM fact_satellite_monthly f
  LEFT JOIN dim_city c ON c.city_key = f.city_key
  LEFT JOIN dim_date d ON d.date_key = f.date_key
  WHERE c.city_key IS NULL OR (f.date_key IS NOT NULL AND d.date_key IS NULL)
  UNION ALL
  SELECT 10, 'orphan_bridge_date_event', COUNT(*)
  FROM bridge_date_event b
  LEFT JOIN dim_date d ON d.date_key = b.date_key
  LEFT JOIN dim_event e ON e.event_key = b.event_key
  WHERE d.date_key IS NULL OR e.event_key IS NULL
  UNION ALL
  SELECT 11, 'orphan_station_city', COUNT(*)
  FROM dim_station s LEFT JOIN dim_city c ON c.city_key = s.city_key WHERE c.city_key IS NULL

  -- ===================== 2. DUPLICATE GRAIN & NATURAL KEY CHECKS =====================
  UNION ALL
  SELECT 12, 'dup_grain_fact_air_quality', COUNT(*) FROM (
    SELECT 1 FROM fact_air_quality GROUP BY station_key, pollutant_key, date_key, hour_key HAVING COUNT(*) > 1
  ) t
  UNION ALL
  SELECT 13, 'dup_grain_fact_air_quality_daily', COUNT(*) FROM (
    SELECT 1 FROM fact_air_quality_daily GROUP BY city_key, pollutant_key, station_type, date_key HAVING COUNT(*) > 1
  ) t
  UNION ALL
  SELECT 14, 'dup_grain_fact_weather_hourly', COUNT(*) FROM (
    SELECT 1 FROM fact_weather_hourly GROUP BY city_key, date_key, hour_key HAVING COUNT(*) > 1
  ) t
  UNION ALL
  SELECT 15, 'dup_grain_fact_fire_daily', COUNT(*) FROM (
    SELECT 1 FROM fact_fire_daily GROUP BY region_key, date_key HAVING COUNT(*) > 1
  ) t
  UNION ALL
  SELECT 16, 'dup_grain_fact_satellite_monthly', COUNT(*) FROM (
    SELECT 1 FROM fact_satellite_monthly GROUP BY city_key, year, month HAVING COUNT(*) > 1
  ) t
  UNION ALL
  SELECT 17, 'dup_nk_dimensions',
    (SELECT COUNT(*) FROM (SELECT 1 FROM dim_station GROUP BY source_station_id, data_source HAVING COUNT(*) > 1) a)
  + (SELECT COUNT(*) FROM (SELECT 1 FROM dim_city GROUP BY city_name HAVING COUNT(*) > 1) b)
  + (SELECT COUNT(*) FROM (SELECT 1 FROM dim_pollutant GROUP BY pollutant_code HAVING COUNT(*) > 1) c)
  + (SELECT COUNT(*) FROM (SELECT 1 FROM dim_date GROUP BY full_date HAVING COUNT(*) > 1) d)

  -- ===================== 3. VALUE BOUNDS & INTERPOLATION INVARIANTS =====================
  UNION ALL
  SELECT 18, 'invalid_conc_fact_air_quality', COUNT(*)
  FROM fact_air_quality WHERE concentration IS NULL OR concentration < 0 OR concentration > 1000
  UNION ALL
  SELECT 19, 'invalid_conc_fact_air_quality_daily', COUNT(*)
  FROM fact_air_quality_daily WHERE avg_conc IS NULL OR avg_conc < 0 OR avg_conc > 1000 OR min_conc < 0 OR max_conc > 1000
  UNION ALL
  SELECT 20, 'interpolated_with_nonzero_readings', COUNT(*)
  FROM fact_air_quality WHERE is_interpolated = 1 AND reading_count > 0
  UNION ALL
  SELECT 21, 'interpolated_gap_gt_3h', COUNT(*) FROM (
    SELECT station_key, pollutant_key, grp, COUNT(*) AS run_len
    FROM (
      SELECT station_key, pollutant_key,
             TIMESTAMPDIFF(HOUR, '2020-01-01 00:00:00',
               TIMESTAMP(STR_TO_DATE(CAST(date_key AS CHAR), '%Y%m%d'), MAKETIME(hour_key, 0, 0)))
             - CAST(ROW_NUMBER() OVER (PARTITION BY station_key, pollutant_key ORDER BY date_key, hour_key) AS SIGNED) AS grp
      FROM fact_air_quality
      WHERE is_interpolated = 1
    ) x
    GROUP BY station_key, pollutant_key, grp
    HAVING COUNT(*) > 3
  ) y

  -- ===================== 4. KEY COVERAGE =====================
  UNION ALL
  SELECT 22, 'dim_date_count_8035', ABS((SELECT COUNT(*) FROM dim_date) - 8035)
  UNION ALL
  SELECT 23, 'dim_time_count_24', ABS((SELECT COUNT(*) FROM dim_time) - 24)
  UNION ALL
  SELECT 24, 'dim_city_count_10', ABS((SELECT COUNT(*) FROM dim_city) - 10)
  UNION ALL
  SELECT 25, 'dim_pollutant_count_6', ABS((SELECT COUNT(*) FROM dim_pollutant) - 6)
  UNION ALL
  SELECT 26, 'unmapped_air_clean_rows',
    (SELECT COUNT(*) FROM air_stg.air_clean a
     LEFT JOIN dim_station st ON st.source_station_id = CAST(a.location_id AS CHAR)
     LEFT JOIN dim_pollutant p ON p.pollutant_code = a.parameter
     WHERE st.station_key IS NULL OR p.pollutant_key IS NULL)

  -- ===================== 5. DAILY COMPLETENESS & EXCEEDANCE LOGIC =====================
  UNION ALL
  SELECT 27, 'daily_completeness_rule_mismatch', COUNT(*)
  FROM fact_air_quality_daily WHERE is_complete <> (valid_hours >= 18)
  UNION ALL
  SELECT 28, 'incomplete_day_flagged_exceedance', COUNT(*)
  FROM fact_air_quality_daily WHERE is_complete = 0 AND (exceeds_neqs_day = 1 OR exceeds_who_day = 1)
  UNION ALL
  SELECT 29, 'complete_day_exceedance_logic_mismatch', COUNT(*)
  FROM fact_air_quality_daily f
  JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key
  WHERE f.is_complete = 1
    AND ((p.neqs_24h IS NOT NULL AND f.exceeds_neqs_day <> (f.avg_conc > p.neqs_24h))
      OR (p.who_24h  IS NOT NULL AND f.exceeds_who_day  <> (f.avg_conc > p.who_24h)))

  -- ===================== 6. DATE BOUNDS & AQI COMPLETENESS =====================
  UNION ALL
  SELECT 30, 'date_range_out_of_bounds',
    (SELECT COUNT(*) FROM fact_air_quality WHERE date_key < 20210101 OR date_key > 20261201)
  + (SELECT COUNT(*) FROM fact_weather_hourly WHERE date_key < 20210101 OR date_key > 20261130)
  + (SELECT COUNT(*) FROM fact_fire_daily WHERE date_key < 20210101 OR date_key > 20261130)
  UNION ALL
  SELECT 31, 'null_aqi_for_pm25_pm10',
    (SELECT COUNT(*) FROM fact_air_quality f JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key
     WHERE p.pollutant_code IN ('pm25','pm10') AND (f.aqi IS NULL OR f.category_key IS NULL))
  + (SELECT COUNT(*) FROM fact_air_quality_daily f JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key
     WHERE p.pollutant_code IN ('pm25','pm10') AND (f.daily_aqi IS NULL OR f.category_key IS NULL))
) checks
ORDER BY ord;
