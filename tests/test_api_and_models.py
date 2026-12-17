"""Automated test suite for SmogLysis analytics math, EPA 2024 AQI parity, and FastAPI endpoints."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from analytics import calibration, simulator, trends
from analytics.db import pm25_to_epa2024_aqi, query_rows
from app.main import app

client = TestClient(app)


# --------------------- 1. EPA 2024 AQI PARITY ---------------------
@pytest.mark.parametrize(
    "conc,expected_aqi,expected_cat",
    [
        (0.0, 0, "Good"),
        (9.0, 50, "Good"),
        (9.1, 51, "Moderate"),
        (35.4, 100, "Moderate"),
        (35.5, 101, "Unhealthy for Sensitive Groups"),
        (325.4, 500, "Hazardous"),
        (326.7, 503, "Hazardous"),  # Beyond-the-AQI extension
    ],
)
def test_epa2024_aqi_breakpoints(conc: float, expected_aqi: int, expected_cat: str):
    res = pm25_to_epa2024_aqi(conc)
    assert res["aqi"] == expected_aqi
    assert res["category_name"] == expected_cat


def test_epa_aqi_matches_live_sql_table():
    rows = query_rows(
        """
        SELECT f.concentration, f.aqi, k.category_name
        FROM fact_air_quality f
        JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
        JOIN dim_aqi_category k ON k.category_key = f.category_key
        WHERE f.concentration > 325.4
        LIMIT 10
        """
    )
    assert len(rows) > 0
    for r in rows:
        res = pm25_to_epa2024_aqi(float(r["concentration"]))
        assert res["aqi"] == int(r["aqi"])
        assert res["category_name"] == r["category_name"]


# --------------------- 2. ANALYTICS ENGINES ---------------------
def test_calibration_safeguards_and_bounds():
    cal = calibration.load_calibration()
    assert cal["min_r2_threshold"] == 0.50
    assert cal["per_city"]["Lahore"]["usable_for_calibration"] is True
    assert cal["per_city"]["Karachi"]["usable_for_calibration"] is False

    lhr_val, lhr_fb = calibration.apply_calibration("Lahore", 100.0, cal)
    assert lhr_fb is False
    assert 100.0 < lhr_val < 200.0

    khi_val, khi_fb = calibration.apply_calibration("Karachi", 15.0, cal)
    assert khi_fb is True  # pooled fallback due to R2 = 0.1028 < 0.50
    assert 0.0 <= khi_val < 40.0

    fsd_val, fsd_fb = calibration.apply_calibration("Faisalabad", 50.0, cal)
    assert fsd_fb is True
    assert 0.0 <= fsd_val <= 1000.0


def test_mann_kendall_monotonic_and_artifacts():
    inc = trends._run_mk([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    assert inc is not None
    assert inc["trend"] == "increasing"
    assert inc["significant_p05"] is True
    assert inc["sens_slope"] == 1.0

    tr = trends.load_trends()
    assert len(tr["satellite_annual_2005_2024"]) == 8
    assert len(tr["ground_monthly_2021_2026"]) == 13


def test_simulator_bounds_and_consistency_warning():
    out = simulator.simulate_what_if(
        city_name="Lahore",
        avg_temp=22.0,
        avg_humidity=70.0,
        avg_wind=4.0,
        rain_mm=0.0,
        foggy_hours=2,
        inversion_hours=8,
        fire_reduction_pct=50.0,
    )
    assert out["is_model_estimate"] is True
    assert 0.0 <= out["predicted_pm25"] <= 1000.0
    assert out["band_low"] <= out["predicted_pm25"] <= out["band_high"]
    assert out["consistency_note"] is not None

    with pytest.raises(ValueError):
        simulator.simulate_what_if(
            city_name="Hyderabad",
            avg_temp=25.0,
            avg_humidity=60.0,
            avg_wind=10.0,
            rain_mm=0.0,
            foggy_hours=0,
            inversion_hours=0,
        )


# --------------------- 3. FASTAPI ENDPOINTS & UI ---------------------
def test_ui_static_assets():
    for path in ("/", "/static/styles.css", "/static/app.js"):
        r = client.get(path)
        assert r.status_code == 200
        assert len(r.text) > 100


def test_meta_and_overview_modes():
    meta = client.get("/api/meta")
    assert meta.status_code == 200
    m = meta.json()
    assert len(m["cities"]) == 10
    assert len(m["epa_categories"]) == 6
    assert m["available_years"] == [2021, 2022, 2023, 2024, 2025, 2026]

    for mode in ("reference", "lowcost", "calibrated"):
        ov = client.get(f"/api/overview?mode={mode}")
        assert ov.status_code == 200
        body = ov.json()
        assert body["mode"] == mode
        assert body["is_model_estimate"] is (mode == "calibrated")
        assert body["totals"]["total_cities"] == 10
        assert body["totals"]["total_stations"] == 336
        assert body["totals"]["satellite_rows"] == 1920


def test_map_excludes_pm10_and_enriches_aqi():
    # On 2024-06-15 in Karachi, only PM10 existed in raw Low-cost data (no PM2.5)
    r = client.get("/api/map?date=2024-06-15&hour=12&mode=lowcost")
    assert r.status_code == 200
    karachi = next(c for c in r.json()["cities"] if c["city_name"] == "Karachi")
    assert karachi["lc_pm25"] is None

    r2 = client.get("/api/map?date=2024-11-15&hour=8&mode=calibrated")
    assert r2.status_code == 200
    d2 = r2.json()
    assert len(d2["stations"]) == 336
    assert len(d2["fire_regions"]) == 2
    lahore = next(c for c in d2["cities"] if c["city_name"] == "Lahore")
    assert lahore["display_pm25"] is not None
    assert lahore["display_aqi"] > 0


def test_trends_olap_quality_and_simulate_api():
    tr = client.get("/api/trends?city=Hyderabad")
    assert tr.status_code == 200
    td = tr.json()
    assert len(td["satellite_monthly"]) == 240
    assert len(td["ground_monthly"]) == 0
    assert len(td["lahore_136d_episode"]) == 136

    for q in (
        "/api/olap?station_type=Reference",
        "/api/olap?province=Punjab&station_type=Reference",
        "/api/olap?city=Lahore&year=2024",
        "/api/olap?station_key=1",
    ):
        res = client.get(q)
        assert res.status_code == 200
        assert len(res.json()["rows"]) > 0

    qual = client.get("/api/quality")
    assert qual.status_code == 200
    qd = qual.json()
    assert len(qd["dq_rejects"]) >= 2
    assert sum(z["stations"] for z in qd["zone_breakdown"]) == 336

    sim_ok = client.post("/api/simulate", json={"city_name": "Lahore", "fire_reduction_pct": 50})
    assert sim_ok.status_code == 200
    assert sim_ok.json()["aqi"] >= 0

    sim_bad_city = client.post("/api/simulate", json={"city_name": "Hyderabad"})
    assert sim_bad_city.status_code == 400

    sim_bad_range = client.post("/api/simulate", json={"city_name": "Lahore", "avg_temp": 99.0})
    assert sim_bad_range.status_code == 422
