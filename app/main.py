"""SmogLysis Live Observatory & Policy Simulator FastAPI service."""
from __future__ import annotations

import pathlib
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from analytics import calibration, simulator, trends
from app.db import pm25_to_epa2024_aqi, query_rows
from app.schemas import SimulateRequest

STATIC_DIR = pathlib.Path(__file__).resolve().parent / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="SmogLysis Live Observatory", version="1.0.0")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def _clean_rows(rows: list[dict]) -> list[dict]:
    """Convert dates/Decimals to JSON-serializable Python primitives."""
    out = []
    for r in rows:
        item = {}
        for k, v in r.items():
            if hasattr(v, "isoformat"):
                item[k] = v.isoformat()
            elif hasattr(v, "__float__") and type(v).__name__ == "Decimal":
                item[k] = float(v)
            else:
                item[k] = v
        out.append(item)
    return out


@app.get("/", include_in_schema=False)
def root():
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        return {"status": "ok", "message": "SmogLysis API running (UI pending Phase D)"}
    return FileResponse(index_file)


@app.get("/api/overview")
def get_overview(mode: Literal["reference", "lowcost", "calibrated"] = "reference"):
    cal = calibration.load_calibration()
    if mode == "reference":
        where_st = "AND f.station_type = 'Reference'"
    elif mode == "lowcost":
        where_st = "AND f.station_type = 'Low-cost'"
    else:
        where_st = ""

    if mode == "calibrated":
        # Prefer Reference per city-day; calibrate Low-cost when Reference is absent
        raw_days = query_rows("""
            SELECT v.city_name, v.province, v.is_core_city, v.date_key, v.station_type, v.pm25_avg,
                   v.exceeds_who_day, v.exceeds_neqs_day, v.is_unhealthy_or_worse
            FROM (
                SELECT c.city_name, c.province, c.is_core_city, f.date_key, f.station_type,
                       f.avg_conc AS pm25_avg, f.exceeds_who_day, f.exceeds_neqs_day,
                       COALESCE(k.is_unhealthy_or_worse, 0) AS is_unhealthy_or_worse,
                       ROW_NUMBER() OVER (PARTITION BY f.city_key, f.date_key ORDER BY f.station_type) AS rn
                FROM fact_air_quality_daily f
                JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
                JOIN dim_city c ON c.city_key = f.city_key
                LEFT JOIN dim_aqi_category k ON k.category_key = f.category_key
                WHERE f.is_complete = 1
            ) v WHERE v.rn = 1
        """)
        by_city: dict[str, dict] = {}
        for r in raw_days:
            city = r["city_name"]
            val = float(r["pm25_avg"])
            is_cal = r["station_type"] == "Low-cost"
            is_fallback = False
            if is_cal:
                val, is_fallback = calibration.apply_calibration(city, val, cal)
            epa = pm25_to_epa2024_aqi(val)
            b = by_city.setdefault(city, {
                "city_name": city, "province": r["province"], "is_core_city": r["is_core_city"],
                "days": 0, "sum_pm25": 0.0, "who_days": 0, "neqs_days": 0, "unhealthy_days": 0,
                "calibrated_days": 0, "is_pooled_fallback": is_fallback,
            })
            b["days"] += 1
            b["sum_pm25"] += val
            b["who_days"] += int(val > 15.0)
            b["neqs_days"] += int(val > 35.0)
            b["unhealthy_days"] += int(epa["is_unhealthy_or_worse"])
            b["calibrated_days"] += int(is_cal)
            b["is_pooled_fallback"] = b["is_pooled_fallback"] or is_fallback
        cities = sorted([
            {
                "city_name": c["city_name"], "province": c["province"], "is_core_city": c["is_core_city"],
                "valid_days": c["days"], "pm25_avg": round(c["sum_pm25"] / c["days"], 1),
                "who_exceedance_pct": round(100 * c["who_days"] / c["days"], 1),
                "neqs_exceedance_pct": round(100 * c["neqs_days"] / c["days"], 1),
                "unhealthy_days": c["unhealthy_days"], "calibrated_days": c["calibrated_days"],
                "is_pooled_fallback": c["is_pooled_fallback"],
            }
            for c in by_city.values()
        ], key=lambda x: x["pm25_avg"], reverse=True)
    else:
        cities = _clean_rows(query_rows(f"""
            SELECT c.city_name, c.province, c.is_core_city, COUNT(*) AS valid_days,
                   ROUND(AVG(f.avg_conc), 1) AS pm25_avg,
                   ROUND(100 * AVG(f.exceeds_who_day), 1) AS who_exceedance_pct,
                   ROUND(100 * AVG(f.exceeds_neqs_day), 1) AS neqs_exceedance_pct,
                   SUM(COALESCE(k.is_unhealthy_or_worse, 0)) AS unhealthy_days,
                   0 AS calibrated_days, FALSE AS is_pooled_fallback
            FROM fact_air_quality_daily f
            JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
            JOIN dim_city c ON c.city_key = f.city_key
            LEFT JOIN dim_aqi_category k ON k.category_key = f.category_key
            WHERE f.is_complete = 1 {where_st}
            GROUP BY c.city_key, c.city_name, c.province, c.is_core_city
            ORDER BY pm25_avg DESC
        """))

    totals = _clean_rows(query_rows("""
        SELECT (SELECT COUNT(*) FROM dim_city) AS total_cities,
               (SELECT COUNT(*) FROM dim_station) AS total_stations,
               (SELECT COUNT(*) FROM dim_station WHERE station_type = 'Reference') AS reference_stations,
               (SELECT COUNT(*) FROM dim_station WHERE station_type = 'Low-cost') AS lowcost_stations,
               (SELECT COUNT(*) FROM fact_air_quality) AS hourly_rows,
               (SELECT COUNT(*) FROM fact_satellite_monthly) AS satellite_rows
    """))[0]
    episodes = _clean_rows(query_rows("SELECT * FROM vw_longest_episode ORDER BY days DESC LIMIT 5"))

    cal_details = cal if mode == "calibrated" else None
    return {
        "mode": mode,
        "is_model_estimate": mode == "calibrated",
        "calibration_summary": cal["pooled"] if mode == "calibrated" else None,
        "calibration_details": cal_details,
        "totals": totals,
        "cities": cities,
        "top_episodes": episodes,
    }


@app.get("/api/meta")
def get_meta():
    cal = calibration.load_calibration()
    models, sim_metrics = simulator.load_models()
    cities = _clean_rows(query_rows("""
        SELECT c.city_key, c.city_name, c.province, c.latitude, c.longitude, c.is_core_city,
               EXISTS(SELECT 1 FROM fact_air_quality_daily f WHERE f.city_key = c.city_key AND f.is_complete = 1) AS has_ground_data,
               EXISTS(SELECT 1 FROM fact_air_quality_daily f WHERE f.city_key = c.city_key AND f.is_complete = 1 AND f.station_type = 'Reference') AS has_reference,
               EXISTS(SELECT 1 FROM fact_satellite_monthly s WHERE s.city_key = c.city_key) AS has_satellite
        FROM dim_city c
        ORDER BY c.is_core_city DESC, c.city_name
    """))
    for c in cities:
        name = c["city_name"]
        c["has_ground_data"] = bool(c["has_ground_data"])
        c["has_reference"] = bool(c["has_reference"])
        c["has_satellite"] = bool(c["has_satellite"])
        c["simulator_available"] = name in models
        c["simulator_metrics"] = sim_metrics.get(name)
        c["simulator_defaults"] = models[name]["smog_season_defaults"] if name in models else None

    bounds = _clean_rows(query_rows("""
        SELECT
          (SELECT MIN(d.full_date) FROM fact_air_quality_daily f JOIN dim_date d USING (date_key) WHERE f.is_complete = 1) AS ground_min,
          (SELECT MAX(d.full_date) FROM fact_air_quality_daily f JOIN dim_date d USING (date_key) WHERE f.is_complete = 1) AS ground_max,
          (SELECT MIN(d.full_date) FROM fact_weather_hourly f JOIN dim_date d USING (date_key)) AS weather_min,
          (SELECT MAX(d.full_date) FROM fact_weather_hourly f JOIN dim_date d USING (date_key)) AS weather_max,
          (SELECT MIN(d.full_date) FROM fact_fire_daily f JOIN dim_date d USING (date_key)) AS fire_min,
          (SELECT MAX(d.full_date) FROM fact_fire_daily f JOIN dim_date d USING (date_key)) AS fire_max,
          (SELECT MIN(CONCAT(year, '-', LPAD(month, 2, '0'), '-01')) FROM fact_satellite_monthly) AS satellite_min,
          (SELECT MAX(CONCAT(year, '-', LPAD(month, 2, '0'), '-01')) FROM fact_satellite_monthly) AS satellite_max
    """))[0]
    years = [int(r["yr"]) for r in query_rows("""
        SELECT DISTINCT d.year AS yr
        FROM fact_air_quality_daily f
        JOIN dim_date d USING (date_key)
        WHERE f.is_complete = 1
        ORDER BY d.year
    """)]
    categories = _clean_rows(query_rows("SELECT * FROM dim_aqi_category ORDER BY category_key"))
    return {
        "cities": cities,
        "date_bounds": bounds,
        "available_years": years,
        "calibration": cal,
        "epa_categories": categories,
    }


@app.get("/api/map")
def get_map(
    date: str = Query(default="2024-11-15", pattern=r"^\d{4}-\d{2}-\d{2}$"),
    hour: int = Query(default=8, ge=0, le=23),
    mode: Literal["reference", "lowcost", "calibrated"] = "reference",
):
    date_key = int(date.replace("-", ""))
    cal = calibration.load_calibration()

    cities = _clean_rows(query_rows("""
        SELECT c.city_key, c.city_name, c.province, c.latitude, c.longitude, c.is_core_city,
               w.temperature, w.humidity, w.wind_speed, w.wind_direction, w.rain_mm,
               w.is_foggy, w.is_inversion_proxy,
               MAX(CASE WHEN f.station_type = 'Reference' THEN ROUND(f.avg_conc, 1) END) AS ref_pm25,
               MAX(CASE WHEN f.station_type = 'Low-cost' THEN ROUND(f.avg_conc, 1) END) AS lc_pm25
        FROM dim_city c
        LEFT JOIN dim_pollutant p ON p.pollutant_code = 'pm25'
        LEFT JOIN fact_weather_hourly w
          ON w.city_key = c.city_key AND w.date_key = %s AND w.hour_key = %s
        LEFT JOIN fact_air_quality_daily f
          ON f.city_key = c.city_key AND f.pollutant_key = p.pollutant_key AND f.date_key = %s AND f.is_complete = 1
        GROUP BY c.city_key, c.city_name, c.province, c.latitude, c.longitude, c.is_core_city,
                 w.temperature, w.humidity, w.wind_speed, w.wind_direction, w.rain_mm, w.is_foggy, w.is_inversion_proxy
        ORDER BY c.city_key
    """, (date_key, hour, date_key)))

    for c in cities:
        c["calibration_fallback"] = False
        if mode == "reference":
            c["display_pm25"] = c["ref_pm25"]
        elif mode == "lowcost":
            c["display_pm25"] = c["lc_pm25"]
        else:
            if c["ref_pm25"] is not None:
                c["display_pm25"] = c["ref_pm25"]
            elif c["lc_pm25"] is not None:
                c["display_pm25"], c["calibration_fallback"] = calibration.apply_calibration(
                    c["city_name"], float(c["lc_pm25"]), cal
                )
            else:
                c["display_pm25"] = None
        if c["display_pm25"] is not None:
            epa = pm25_to_epa2024_aqi(float(c["display_pm25"]))
            c["display_aqi"] = epa["aqi"]
            c["category_name"] = epa["category_name"]
            c["is_unhealthy_or_worse"] = epa["is_unhealthy_or_worse"]
        else:
            c["display_aqi"] = None
            c["category_name"] = None
            c["is_unhealthy_or_worse"] = None

    stations = _clean_rows(query_rows("""
        SELECT st.station_key, st.station_name, c.city_name, st.station_type, st.zone_type,
               st.data_source, st.latitude, st.longitude,
               ROUND(f.concentration, 1) AS hour_pm25, f.aqi, k.category_name, f.is_interpolated
        FROM dim_station st
        JOIN dim_city c ON c.city_key = st.city_key
        LEFT JOIN dim_pollutant p ON p.pollutant_code = 'pm25'
        LEFT JOIN fact_air_quality f
          ON f.station_key = st.station_key AND f.pollutant_key = p.pollutant_key
         AND f.date_key = %s AND f.hour_key = %s
        LEFT JOIN dim_aqi_category k ON k.category_key = f.category_key
        ORDER BY st.station_type, c.city_name, st.station_name
    """, (date_key, hour)))

    if mode == "calibrated":
        for s in stations:
            if s["station_type"] == "Low-cost" and s["hour_pm25"] is not None:
                cal_val, cal_fb = calibration.apply_calibration(s["city_name"], float(s["hour_pm25"]), cal)
                cal_epa = pm25_to_epa2024_aqi(cal_val)
                s["calibrated_pm25"] = cal_val
                s["calibration_fallback"] = cal_fb
                s["calibrated_aqi"] = cal_epa["aqi"]
                s["calibrated_category"] = cal_epa["category_name"]

    fires = _clean_rows(query_rows("""
        SELECT r.region_name, r.country, r.min_lat, r.max_lat, r.min_lon, r.max_lon,
               COALESCE(ff.hotspot_count, 0) AS hotspot_count,
               ROUND(COALESCE(ff.avg_frp, 0), 1) AS avg_frp,
               COALESCE(ff.high_confidence_count, 0) AS high_confidence_count
        FROM dim_fire_region r
        LEFT JOIN fact_fire_daily ff ON ff.region_key = r.region_key AND ff.date_key = %s
        ORDER BY r.region_key
    """, (date_key,)))

    return {
        "date": date,
        "hour": hour,
        "mode": mode,
        "is_model_estimate": mode == "calibrated",
        "cities": cities,
        "stations": stations,
        "fire_regions": fires,
    }


@app.get("/api/trends")
def get_trends(city: str = Query(default="Lahore")):
    sat = _clean_rows(query_rows("""
        SELECT f.year, f.month, ROUND(f.pm25, 2) AS pm25, ROUND(f.aod, 4) AS aod,
               f.no2, ROUND(f.rain_mm, 1) AS rain_mm
        FROM fact_satellite_monthly f
        JOIN dim_city c ON c.city_key = f.city_key AND c.city_name = %s
        ORDER BY f.year, f.month
    """, (city,)))

    ground = _clean_rows(query_rows("""
        SELECT f.station_type, d.year, d.month, ROUND(AVG(f.avg_conc), 1) AS pm25, COUNT(*) AS complete_days
        FROM fact_air_quality_daily f
        JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
        JOIN dim_city c ON c.city_key = f.city_key AND c.city_name = %s
        JOIN dim_date d ON d.date_key = f.date_key
        WHERE f.is_complete = 1
        GROUP BY f.station_type, d.year, d.month
        ORDER BY f.station_type, d.year, d.month
    """, (city,)))

    episode_replay = _clean_rows(query_rows("""
        SELECT w.full_date, ROUND(w.pm25_avg, 1) AS pm25_avg, ROUND(w.avg_temp, 1) AS avg_temp,
               ROUND(w.avg_wind, 1) AS avg_wind, ROUND(w.rain_mm, 1) AS rain_mm,
               w.foggy_hours, w.inversion_hours,
               COALESCE(fpk.hotspot_count, 0) AS punjab_pk_fires,
               COALESCE(fin.hotspot_count, 0) AS punjab_in_fires
        FROM vw_weather_air_daily w
        JOIN dim_date d ON d.full_date = w.full_date
        LEFT JOIN (
            SELECT ff.date_key, ff.hotspot_count
            FROM fact_fire_daily ff
            JOIN dim_fire_region r ON r.region_key = ff.region_key AND r.region_name = 'Punjab_PK'
        ) fpk ON fpk.date_key = d.date_key
        LEFT JOIN (
            SELECT ff.date_key, ff.hotspot_count
            FROM fact_fire_daily ff
            JOIN dim_fire_region r ON r.region_key = ff.region_key AND r.region_name = 'Punjab_Haryana_IN'
        ) fin ON fin.date_key = d.date_key
        WHERE w.city_name = 'Lahore' AND w.full_date BETWEEN '2024-10-07' AND '2025-02-19'
        ORDER BY w.full_date
    """))

    tr = trends.load_trends()
    return {
        "city": city,
        "satellite_monthly": sat,
        "ground_monthly": ground,
        "mann_kendall": {
            "satellite": [x for x in tr["satellite_annual_2005_2024"] if x["city_name"] == city],
            "ground": [x for x in tr["ground_monthly_2021_2026"] if x["city_name"] == city],
        },
        "lahore_136d_episode": episode_replay,
    }


@app.post("/api/simulate")
def post_simulate(req: SimulateRequest):
    try:
        return simulator.simulate_what_if(**req.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/olap")
def get_olap(
    province: str | None = None,
    city: str | None = None,
    station_key: int | None = None,
    year: int | None = None,
    station_type: Literal["Reference", "Low-cost"] = "Reference",
):
    if station_key is not None:
        # Level 4: Hour-of-day profile for a single station
        rows = _clean_rows(query_rows("""
            SELECT t.hour_key, t.hour_label, t.day_part, ROUND(AVG(f.concentration), 1) AS pm25_avg,
                   COUNT(*) AS readings
            FROM fact_air_quality f
            JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
            JOIN dim_date d ON d.date_key = f.date_key
            JOIN dim_time t ON t.hour_key = f.hour_key
            WHERE f.station_key = %s AND f.is_interpolated = 0
              AND (%s IS NULL OR d.year = %s)
            GROUP BY t.hour_key, t.hour_label, t.day_part
            ORDER BY t.hour_key
        """, (station_key, year, year)))
        level = "hour"
    elif city:
        # Level 3: Stations within selected city (Reference vs Low-cost kept separate)
        rows = _clean_rows(query_rows("""
            SELECT st.station_key, st.station_name, st.station_type, st.zone_type,
                   ROUND(AVG(f.concentration), 1) AS pm25_avg, COUNT(*) AS readings
            FROM fact_air_quality f
            JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
            JOIN dim_station st ON st.station_key = f.station_key
            JOIN dim_city c ON c.city_key = st.city_key AND c.city_name = %s
            JOIN dim_date d ON d.date_key = f.date_key
            WHERE f.is_interpolated = 0 AND (%s IS NULL OR d.year = %s)
            GROUP BY st.station_key, st.station_name, st.station_type, st.zone_type
            ORDER BY st.station_type, pm25_avg DESC
        """, (city, year, year)))
        level = "station"
    elif province:
        # Level 2: Cities within province
        rows = _clean_rows(query_rows("""
            SELECT c.city_name, f.station_type, ROUND(AVG(f.avg_conc), 1) AS pm25_avg, COUNT(*) AS valid_days
            FROM fact_air_quality_daily f
            JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
            JOIN dim_city c ON c.city_key = f.city_key AND c.province = %s
            JOIN dim_date d ON d.date_key = f.date_key
            WHERE f.is_complete = 1 AND f.station_type = %s AND (%s IS NULL OR d.year = %s)
            GROUP BY c.city_name, f.station_type
            ORDER BY pm25_avg DESC
        """, (province, station_type, year, year)))
        level = "city"
    else:
        # Level 1: Province roll-up
        rows = _clean_rows(query_rows("""
            SELECT c.province, f.station_type, ROUND(AVG(f.avg_conc), 1) AS pm25_avg, COUNT(*) AS valid_days
            FROM fact_air_quality_daily f
            JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
            JOIN dim_city c ON c.city_key = f.city_key
            JOIN dim_date d ON d.date_key = f.date_key
            WHERE f.is_complete = 1 AND f.station_type = %s AND (%s IS NULL OR d.year = %s)
            GROUP BY c.province, f.station_type
            ORDER BY pm25_avg DESC
        """, (station_type, year, year)))
        level = "province"

    if city:
        events = _clean_rows(query_rows("""
            SELECT city_name, event_type, season, pm25_event, pm25_baseline, pct_change
            FROM vw_event_effect
            WHERE city_name = %s
            ORDER BY ABS(pct_change) DESC LIMIT 40
        """, (city,)))
    elif province:
        events = _clean_rows(query_rows("""
            SELECT e.city_name, e.event_type, e.season, e.pm25_event, e.pm25_baseline, e.pct_change
            FROM vw_event_effect e
            JOIN dim_city c ON c.city_name = e.city_name AND c.province = %s
            ORDER BY ABS(e.pct_change) DESC LIMIT 40
        """, (province,)))
    else:
        events = _clean_rows(query_rows("""
            SELECT city_name, event_type, season, pm25_event, pm25_baseline, pct_change
            FROM vw_event_effect
            ORDER BY ABS(pct_change) DESC LIMIT 40
        """))

    return {"level": level, "rows": rows, "event_effects": events}


@app.get("/api/quality")
def get_quality():
    etl = _clean_rows(query_rows("""
        SELECT run_id, run_ts, step, source, rows_read, rows_loaded, rows_rejected, note
        FROM air_stg.etl_log ORDER BY run_id DESC LIMIT 20
    """))
    rejects = _clean_rows(query_rows("""
        SELECT reason, COUNT(*) AS rejected_rows, ROUND(MIN(value), 2) AS min_val, ROUND(MAX(value), 2) AS max_val
        FROM air_stg.dq_rejects GROUP BY reason ORDER BY rejected_rows DESC
    """))
    stations = _clean_rows(query_rows("""
        SELECT agg.station_key, st.station_name, c.city_name, st.station_type, st.zone_type, p.pollutant_code,
               STR_TO_DATE(CAST(agg.min_dk AS CHAR), '%%Y%%m%%d') AS first_day,
               STR_TO_DATE(CAST(agg.max_dk AS CHAR), '%%Y%%m%%d') AS last_day,
               agg.hours_present, agg.hours_interpolated,
               ROUND(100 * (agg.hours_present - agg.hours_interpolated) /
                     GREATEST(1, (DATEDIFF(STR_TO_DATE(CAST(agg.max_dk AS CHAR), '%%Y%%m%%d'),
                                           STR_TO_DATE(CAST(agg.min_dk AS CHAR), '%%Y%%m%%d')) + 1) * 24), 1) AS completeness_pct,
               ROUND(100 * agg.hours_interpolated / agg.hours_present, 1) AS interpolated_pct
        FROM (
            SELECT station_key, pollutant_key, MIN(date_key) AS min_dk, MAX(date_key) AS max_dk,
                   COUNT(*) AS hours_present, SUM(is_interpolated) AS hours_interpolated
            FROM fact_air_quality
            GROUP BY station_key, pollutant_key
            ORDER BY hours_present DESC
            LIMIT 100
        ) agg
        JOIN dim_station st ON st.station_key = agg.station_key
        JOIN dim_city c ON c.city_key = st.city_key
        JOIN dim_pollutant p ON p.pollutant_key = agg.pollutant_key
        ORDER BY agg.hours_present DESC
    """))
    zones = _clean_rows(query_rows("""
        SELECT zone_type, COUNT(*) AS stations FROM dim_station GROUP BY zone_type ORDER BY stations DESC
    """))
    return {
        "etl_log": etl,
        "dq_rejects": rejects,
        "station_quality_top100": stations,
        "zone_breakdown": zones,
    }


app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="static_root")
