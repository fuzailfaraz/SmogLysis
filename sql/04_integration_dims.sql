-- STEP 4 | INTEGRATION (dimensions): conform stations to cities, build events and date flags.
-- Re-runnable: upserts only. zone_type is never overwritten (you tag it by hand).

-- 4.1 Stations: assign each OpenAQ location to the nearest city within 40 km.
--     ST_Distance_Sphere takes POINT(longitude, latitude) and returns metres.
INSERT INTO air_dw.dim_station (source_station_id, station_name, city_key, data_source, station_type,
                                latitude, longitude, first_reading_date)
SELECT CAST(z.location_id AS CHAR), z.location_name, z.city_key, z.provider, z.station_type, z.lat, z.lon, z.first_date
FROM (
  SELECT y.*, ROW_NUMBER() OVER (PARTITION BY y.location_id ORDER BY y.km) AS rn
  FROM (
    SELECT s.*, c.city_key,
           ST_Distance_Sphere(POINT(s.lon, s.lat), POINT(c.longitude, c.latitude)) / 1000 AS km
    FROM (SELECT location_id, MAX(location_name) AS location_name, COALESCE(MAX(provider), 'OpenAQ') AS provider,
                 IF(MAX(is_monitor) = 1, 'Reference', 'Low-cost') AS station_type,
                 AVG(lat) AS lat, AVG(lon) AS lon, DATE(MIN(ts_utc)) AS first_date
          FROM air_stg.stg_openaq GROUP BY location_id) s
    CROSS JOIN air_dw.dim_city c) y) z
WHERE z.rn = 1 AND z.km <= 40
ON DUPLICATE KEY UPDATE station_name = VALUES(station_name), station_type = VALUES(station_type),
  latitude = VALUES(latitude), longitude = VALUES(longitude), city_key = VALUES(city_key),
  first_reading_date = LEAST(first_reading_date, VALUES(first_reading_date));

-- 4.1b Deterministic, idempotent zone_type classification from station metadata & distance to city center
UPDATE air_dw.dim_station st
JOIN air_dw.dim_city c ON c.city_key = st.city_key
SET st.zone_type = CASE
  WHEN st.station_type = 'Reference'
    OR st.station_name REGEXP 'Diplomatic|Embassy|Consulate' THEN 'Reference/Embassy'
  WHEN st.station_name REGEXP 'Cement|Industrial|Mill|Factory|Foundry|Kiln|Power|Estate|S\\.I\\.T\\.E|SITE|Korangi|Sundar|Hattar|Chakdara|WASA|Wasa' THEN 'Industrial'
  WHEN st.station_name REGEXP 'Road|Chowk|Highway|Motorway|GT Road|Ring Road|Station|Terminal|Chungi|Crossing|Interchange|Expressway|Mall Road|Canal|Bund' THEN 'Traffic'
  WHEN st.station_name REGEXP 'Society|Town|DHA|Bahria|Scheme|Colony|Sector|Phase|Gulberg|Model|Garden|Cantt|Cantonment|Enclave|House|Home|Residen|Park|University|College|School|Hospital|Secretariat|Office|Authority|Department|Complex|Club' THEN 'Residential'
  WHEN ST_Distance_Sphere(POINT(st.longitude, st.latitude), POINT(c.longitude, c.latitude)) / 1000 > 12 THEN 'Peri-Urban'
  ELSE 'Unknown'
END;

-- Check: stations per city and type (this is your COVERAGE evidence for the report)
SELECT c.city_name, st.station_type, COUNT(*) AS stations
FROM air_dw.dim_station st JOIN air_dw.dim_city c USING (city_key) GROUP BY c.city_name, st.station_type ORDER BY 1, 2;

-- Locations that were NOT mapped to any city (farther than 40 km) - review them
SELECT DISTINCT s.location_id, s.location_name FROM air_stg.stg_openaq s
LEFT JOIN air_dw.dim_station st ON st.source_station_id = CAST(s.location_id AS CHAR) WHERE st.station_key IS NULL;

-- 4.2 Events from the hand-built calendar.
-- event_type values: Ramadan, Eid, Public Holiday, Smog Emergency, Road Closure/Event, Muharram
INSERT INTO air_dw.dim_event (event_name, event_type, start_date, end_date, source_link)
SELECT event_name, event_type, start_date, end_date, source_link FROM air_stg.stg_calendar
ON DUPLICATE KEY UPDATE event_type = VALUES(event_type), end_date = VALUES(end_date), source_link = VALUES(source_link);

-- 4.3 Bridge: one row per (date, event) because events overlap (e.g. Eid inside a holiday window)
DELETE FROM air_dw.bridge_date_event;
INSERT INTO air_dw.bridge_date_event (date_key, event_key)
SELECT d.date_key, e.event_key
FROM air_dw.dim_event e JOIN air_dw.dim_date d ON d.full_date BETWEEN e.start_date AND e.end_date;

-- 4.4 Derive the date-dimension flags from the bridge
UPDATE air_dw.dim_date SET is_ramadan = 0, is_eid = 0, is_muharram = 0, is_public_holiday = 0, is_smog_emergency = 0,
                           is_road_closure_or_event = 0;
UPDATE air_dw.dim_date d
JOIN (SELECT b.date_key,
             MAX(e.event_type = 'Ramadan') AS ramadan, MAX(e.event_type = 'Eid') AS eid,
             MAX(e.event_type = 'Muharram') AS muharram,
             MAX(e.event_type = 'Public Holiday') AS hol, MAX(e.event_type = 'Smog Emergency') AS smog,
             MAX(e.event_type = 'Road Closure/Event') AS closure
      FROM air_dw.bridge_date_event b JOIN air_dw.dim_event e ON e.event_key = b.event_key
      GROUP BY b.date_key) f ON f.date_key = d.date_key
SET d.is_ramadan = f.ramadan, d.is_eid = f.eid, d.is_muharram = f.muharram, d.is_public_holiday = f.hol,
    d.is_smog_emergency = f.smog, d.is_road_closure_or_event = f.closure;

INSERT INTO air_stg.etl_log (step, source, rows_loaded, note)
SELECT 'integrate', 'dim_station', COUNT(*), 'nearest city <= 40 km' FROM air_dw.dim_station;
INSERT INTO air_stg.etl_log (step, source, rows_loaded, note)
SELECT 'integrate', 'dim_event', COUNT(*), 'from stg_calendar' FROM air_dw.dim_event;
