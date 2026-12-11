-- STEP 5 | INTEGRATION (cleaning): all in SQL, inside the staging database.
-- Order: dedupe + UTC->PKT  ->  flag bad rows  ->  log rejects  ->  hourly grid  ->  interpolate gaps <= 3 h.
-- Processes stations in 16 deterministic location buckets (preserving complete per-station series)
-- so each InnoDB transaction & window sort stays bounded inside small MySQL buffer pools.
USE air_stg;
SET SESSION sort_buffer_size = 33554432;      -- 32 MB
SET SESSION read_rnd_buffer_size = 8388608;   -- 8 MB
SET SESSION tmp_table_size = 536870912;       -- 512 MB
SET SESSION max_heap_table_size = 536870912;  -- 512 MB
SET SESSION net_read_timeout = 600;
SET SESSION net_write_timeout = 600;

-- Helper lookup: assigns each location_id to bucket 0..15
DROP TABLE IF EXISTS air_loc_buckets;
CREATE TABLE air_loc_buckets (
  location_id BIGINT PRIMARY KEY,
  bucket TINYINT NOT NULL,
  KEY ix_b (bucket, location_id)
);
INSERT INTO air_loc_buckets (location_id, bucket)
SELECT location_id, MOD(ABS(location_id), 16)
FROM (SELECT DISTINCT location_id FROM stg_openaq) s;

-- 5.1–5.5 Target tables created up front with narrow schemas and explicit keys
DROP TABLE IF EXISTS air_dedup;
CREATE TABLE air_dedup (
  location_id BIGINT NOT NULL, sensor_id BIGINT, parameter VARCHAR(20) NOT NULL, unit VARCHAR(20),
  value DOUBLE, observed_count INT, expected_count INT, ts_utc DATETIME NOT NULL, ts_local DATETIME NOT NULL,
  PRIMARY KEY (location_id, parameter, ts_local),
  KEY ix_dd_val (location_id, parameter, value, ts_local)
);

DROP TABLE IF EXISTS air_flagged;
CREATE TABLE air_flagged (
  location_id BIGINT NOT NULL, parameter VARCHAR(20) NOT NULL, ts_utc DATETIME NOT NULL, ts_local DATETIME NOT NULL,
  value DOUBLE, observed_count INT, expected_count INT, reject_reason VARCHAR(40),
  PRIMARY KEY (location_id, parameter, ts_local),
  KEY ix_af_reason (reject_reason)
);

DELETE FROM dq_rejects WHERE source = 'openaq';

DROP TABLE IF EXISTS air_valid;
CREATE TABLE air_valid (
  location_id BIGINT NOT NULL, parameter VARCHAR(20) NOT NULL, ts_local DATETIME NOT NULL,
  value DOUBLE, observed_count INT, expected_count INT,
  PRIMARY KEY (location_id, parameter, ts_local)
);

DROP TABLE IF EXISTS air_grid;
CREATE TABLE air_grid (
  location_id BIGINT NOT NULL, parameter VARCHAR(20) NOT NULL, ts_local DATETIME NOT NULL,
  PRIMARY KEY (location_id, parameter, ts_local)
);

DROP TABLE IF EXISTS air_clean;
CREATE TABLE air_clean (
  location_id BIGINT NOT NULL, parameter VARCHAR(20) NOT NULL, ts_local DATETIME NOT NULL, value DOUBLE,
  reading_count INT, expected_count INT, is_interpolated TINYINT(1),
  PRIMARY KEY (location_id, parameter, ts_local)
);

DROP PROCEDURE IF EXISTS sp_run_clean_pipeline;
DELIMITER $$
CREATE PROCEDURE sp_run_clean_pipeline()
BEGIN
  DECLARE b INT DEFAULT 0;
  WHILE b < 16 DO
    -- 5.1 Deduplicate and convert UTC to Pakistan Standard Time (UTC+5, no daylight saving)
    INSERT INTO air_dedup (location_id, sensor_id, parameter, unit, value, observed_count, expected_count, ts_utc, ts_local)
    SELECT location_id, sensor_id, parameter, unit, value, observed_count, expected_count, ts_utc,
           DATE_ADD(ts_utc, INTERVAL 5 HOUR) AS ts_local
    FROM (SELECT s.location_id, s.sensor_id, s.parameter, s.unit, s.value, s.observed_count, s.expected_count, s.ts_utc,
                 ROW_NUMBER() OVER (PARTITION BY s.location_id, s.parameter, s.ts_utc ORDER BY s.sensor_id) AS rn
          FROM air_loc_buckets bk
          JOIN stg_openaq s ON s.location_id = bk.location_id
          WHERE bk.bucket = b) x
    WHERE rn = 1;
    COMMIT;

    -- 5.2 Flag impossible values, wrong units and stuck sensors (>= 12 identical consecutive records)
    INSERT INTO air_flagged (location_id, parameter, ts_utc, ts_local, value, observed_count, expected_count, reject_reason)
    SELECT y.location_id, y.parameter, y.ts_utc, y.ts_local, y.value, y.observed_count, y.expected_count,
           CASE
             WHEN y.value IS NULL THEN 'null_value'
             WHEN y.value < 0 OR y.value > 1000 THEN 'negative_or_extreme'
             WHEN LOWER(COALESCE(y.unit, '')) NOT IN ('µg/m³', 'ug/m3') THEN 'non_ugm3_unit'
             WHEN y.run_len >= 12 AND y.value > 0 THEN 'stuck_sensor_12h'
             ELSE NULL END AS reject_reason
    FROM (SELECT x.*, COUNT(*) OVER (PARTITION BY x.location_id, x.parameter, x.island, x.value) AS run_len
          FROM (SELECT d.location_id, d.parameter, d.ts_utc, d.ts_local, d.unit, d.value, d.observed_count, d.expected_count,
                       CAST(ROW_NUMBER() OVER (PARTITION BY d.location_id, d.parameter ORDER BY d.ts_local) AS SIGNED)
                     - CAST(ROW_NUMBER() OVER (PARTITION BY d.location_id, d.parameter, d.value ORDER BY d.ts_local) AS SIGNED) AS island
                FROM air_loc_buckets bk
                JOIN air_dedup d ON d.location_id = bk.location_id
                WHERE bk.bucket = b) x) y;
    COMMIT;

    -- 5.3 Log rejects and keep valid rows
    INSERT INTO dq_rejects (source, reason, location_id, parameter, ts_utc, value)
    SELECT 'openaq', f.reject_reason, f.location_id, f.parameter, f.ts_utc, f.value
    FROM air_loc_buckets bk
    JOIN air_flagged f ON f.location_id = bk.location_id
    WHERE bk.bucket = b AND f.reject_reason IS NOT NULL;

    INSERT INTO air_valid (location_id, parameter, ts_local, value, observed_count, expected_count)
    SELECT f.location_id, f.parameter, f.ts_local, f.value, f.observed_count, f.expected_count
    FROM air_loc_buckets bk
    JOIN air_flagged f ON f.location_id = bk.location_id
    WHERE bk.bucket = b AND f.reject_reason IS NULL;
    COMMIT;

    -- 5.4 Hourly grid per location+parameter between its first and last valid hour
    INSERT INTO air_grid (location_id, parameter, ts_local)
    SELECT k.location_id, k.parameter, TIMESTAMP(d.full_date, MAKETIME(t.hour_key, 0, 0)) AS ts_local
    FROM (SELECT v.location_id, v.parameter, MIN(v.ts_local) AS mn, MAX(v.ts_local) AS mx
          FROM air_loc_buckets bk
          JOIN air_valid v ON v.location_id = bk.location_id
          WHERE bk.bucket = b
          GROUP BY v.location_id, v.parameter) k
    JOIN air_dw.dim_date d ON d.full_date BETWEEN DATE(k.mn) AND DATE(k.mx)
    CROSS JOIN air_dw.dim_time t
    WHERE TIMESTAMP(d.full_date, MAKETIME(t.hour_key, 0, 0)) BETWEEN k.mn AND k.mx;
    COMMIT;

    -- 5.5 Interpolate ONLY gaps of up to 3 consecutive missing hours
    INSERT INTO air_clean (location_id, parameter, ts_local, value, reading_count, expected_count, is_interpolated)
    SELECT location_id, parameter, ts_local,
           CASE WHEN value IS NOT NULL THEN value
                ELSE prev_val + (next_val - prev_val) * TIMESTAMPDIFF(HOUR, prev_ts, ts_local)
                                                      / TIMESTAMPDIFF(HOUR, prev_ts, next_ts) END,
           COALESCE(reading_count, 0), COALESCE(expected_count, 1), value IS NULL
    FROM (
      SELECT f.*,
             MAX(value)    OVER (PARTITION BY location_id, parameter, fgrp) AS prev_val,
             MIN(ts_local) OVER (PARTITION BY location_id, parameter, fgrp) AS prev_ts,
             MAX(value)    OVER (PARTITION BY location_id, parameter, bgrp) AS next_val,
             MAX(ts_local) OVER (PARTITION BY location_id, parameter, bgrp) AS next_ts
      FROM (
        SELECT g.location_id, g.parameter, g.ts_local, v.value,
               v.observed_count AS reading_count, v.expected_count,
               COUNT(v.value) OVER (PARTITION BY g.location_id, g.parameter ORDER BY g.ts_local)      AS fgrp,
               COUNT(v.value) OVER (PARTITION BY g.location_id, g.parameter ORDER BY g.ts_local DESC) AS bgrp
        FROM air_loc_buckets bk
        JOIN air_grid g ON g.location_id = bk.location_id
        LEFT JOIN air_valid v ON v.location_id = g.location_id AND v.parameter = g.parameter AND v.ts_local = g.ts_local
        WHERE bk.bucket = b
      ) f
    ) x
    WHERE value IS NOT NULL
       OR (prev_val IS NOT NULL AND next_val IS NOT NULL AND TIMESTAMPDIFF(HOUR, prev_ts, next_ts) - 1 <= 3);
    COMMIT;

    SET b = b + 1;
  END WHILE;
END$$
DELIMITER ;

CALL sp_run_clean_pipeline();
DROP PROCEDURE IF EXISTS sp_run_clean_pipeline;

-- Audit log entries & sanity checks
INSERT INTO etl_log (step, source, rows_read, rows_loaded, rows_rejected, note)
SELECT 'clean', 'openaq dedup', (SELECT COUNT(*) FROM stg_openaq), COUNT(*),
       (SELECT COUNT(*) FROM stg_openaq) - COUNT(*), 'duplicate location/parameter/hour removed' FROM air_dedup;

INSERT INTO etl_log (step, source, rows_read, rows_loaded, rows_rejected, note)
SELECT 'clean', 'openaq validity', (SELECT COUNT(*) FROM air_dedup), COUNT(*),
       (SELECT COUNT(*) FROM air_dedup) - COUNT(*), 'see dq_rejects' FROM air_valid;

INSERT INTO etl_log (step, source, rows_read, rows_loaded, note)
SELECT 'clean', 'air_clean', (SELECT COUNT(*) FROM air_grid), COUNT(*),
       CONCAT('interpolated=', SUM(is_interpolated)) FROM air_clean;

SELECT reason, COUNT(*) AS rejected_rows FROM dq_rejects WHERE source = 'openaq' GROUP BY reason;

-- Sanity: share of interpolated hours and the longest gap actually filled (must be <= 3)
SELECT COUNT(*) AS hours, SUM(is_interpolated) AS interpolated,
       ROUND(100 * SUM(is_interpolated) / COUNT(*), 2) AS pct_interpolated FROM air_clean;

SELECT COALESCE(MAX(gap_len), 0) AS max_interpolated_gap_hours
FROM (
  SELECT location_id, parameter, grp, COUNT(*) AS gap_len
  FROM (
    SELECT location_id, parameter, ts_local,
           TIMESTAMPDIFF(HOUR, '2021-01-01 00:00:00', ts_local)
             - CAST(ROW_NUMBER() OVER (PARTITION BY location_id, parameter ORDER BY ts_local) AS SIGNED) AS grp
    FROM air_clean
    WHERE is_interpolated = 1
  ) g
  GROUP BY location_id, parameter, grp
) s;
