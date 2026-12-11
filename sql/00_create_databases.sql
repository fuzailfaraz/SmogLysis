-- STEP 0 | MySQL 8.0+ required (window functions + recursive CTEs). Check first:
SELECT VERSION();

-- Two databases = two layers:
--   air_stg : staging (raw-like landing tables + cleaning work tables + logs)
--   air_dw  : the star schema (dimensions + facts + views)
CREATE DATABASE IF NOT EXISTS air_stg CHARACTER SET utf8mb4;
CREATE DATABASE IF NOT EXISTS air_dw  CHARACTER SET utf8mb4;

-- Needed for LOAD DATA LOCAL INFILE (also tick OPT_LOCAL_INFILE=1 in the Workbench
-- connection: Manage Connections > Advanced > Others).
SET GLOBAL local_infile = 1;

SHOW DATABASES LIKE 'air_%';
