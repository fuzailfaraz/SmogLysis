"""20-year Satellite (2005-2024) + Ground Sensor (2021-2026) Mann-Kendall trend analyzer (pure NumPy/Pandas)."""
from __future__ import annotations

import json
import math
from typing import Any

import numpy as np
import pandas as pd

from analytics.db import ARTIFACTS_DIR, query_df

ARTIFACT_PATH = ARTIFACTS_DIR / "trends.json"


def _run_mk(values: list[float], min_len: int = 8) -> dict[str, Any] | None:
    """Original Mann-Kendall trend test with tie-corrected variance and Sen's slope."""
    clean = np.asarray([float(v) for v in values if pd.notna(v)], dtype=float)
    n = len(clean)
    if n < min_len:
        return None

    s = 0
    slopes: list[float] = []
    for i in range(n - 1):
        diffs = clean[i + 1 :] - clean[i]
        s += int(np.sum(np.sign(diffs)))
        steps = np.arange(1, n - i, dtype=float)
        slopes.extend((diffs / steps).tolist())

    # Tie-corrected variance Var(S)
    _, counts = np.unique(clean, return_counts=True)
    tie_term = int(np.sum(counts * (counts - 1) * (2 * counts + 5)))
    var_s = (n * (n - 1) * (2 * n + 5) - tie_term) / 18.0

    if var_s <= 0:
        z = 0.0
    elif s > 0:
        z = (s - 1.0) / math.sqrt(var_s)
    elif s < 0:
        z = (s + 1.0) / math.sqrt(var_s)
    else:
        z = 0.0

    p_val = math.erfc(abs(z) / math.sqrt(2.0))
    tau = s / (0.5 * n * (n - 1))
    sens_slope = float(np.median(slopes)) if slopes else 0.0
    intercept = float(np.median(clean) - sens_slope * (n - 1) / 2.0)

    if p_val <= 0.05:
        trend = "increasing" if z > 0 else "decreasing"
    else:
        trend = "no trend"

    return {
        "n_points": n,
        "trend": trend,
        "significant_p05": bool(p_val <= 0.05),
        "p_value": round(p_val, 5),
        "tau": round(tau, 4),
        "sens_slope": round(sens_slope, 4),
        "intercept": round(intercept, 4),
    }


def compute_and_save() -> dict[str, Any]:
    """Compute Mann-Kendall + Sen's slope on satellite annual and ground monthly series."""
    sat_sql = """
        SELECT c.city_name, f.year, f.month, f.pm25, f.aod, f.no2, f.rain_mm
        FROM fact_satellite_monthly f
        JOIN dim_city c ON c.city_key = f.city_key
        ORDER BY c.city_name, f.year, f.month
    """
    sat = query_df(sat_sql)

    sat_annual_trends: list[dict[str, Any]] = []
    if not sat.empty:
        for city, grp in sat.groupby("city_name"):
            ann = grp.groupby("year", as_index=False).agg(pm25=("pm25", "mean"), aod=("aod", "mean"), no2=("no2", "mean"))
            pm_mk = _run_mk(ann["pm25"].tolist(), min_len=8)
            aod_mk = _run_mk(ann["aod"].tolist(), min_len=8)
            no2_mk = _run_mk((ann["no2"] / 1e15).tolist(), min_len=8)
            sat_annual_trends.append({
                "city_name": str(city),
                "years": f"{int(ann['year'].min())}-{int(ann['year'].max())}",
                "pm25_annual_slope_ugm3_per_yr": pm_mk["sens_slope"] if pm_mk else None,
                "pm25_p_value": pm_mk["p_value"] if pm_mk else None,
                "pm25_trend": pm_mk["trend"] if pm_mk else None,
                "aod_annual_slope_per_yr": aod_mk["sens_slope"] if aod_mk else None,
                "aod_p_value": aod_mk["p_value"] if aod_mk else None,
                "no2_1e15_slope_per_yr": no2_mk["sens_slope"] if no2_mk else None,
                "no2_p_value": no2_mk["p_value"] if no2_mk else None,
            })

    gnd_sql = """
        SELECT c.city_name, f.station_type, d.year, d.month, AVG(f.avg_conc) AS pm25, COUNT(*) AS complete_days
        FROM fact_air_quality_daily f
        JOIN dim_pollutant p ON p.pollutant_key = f.pollutant_key AND p.pollutant_code = 'pm25'
        JOIN dim_city c ON c.city_key = f.city_key
        JOIN dim_date d ON d.date_key = f.date_key
        WHERE f.is_complete = 1
        GROUP BY c.city_name, f.station_type, d.year, d.month
        ORDER BY c.city_name, f.station_type, d.year, d.month
    """
    gnd = query_df(gnd_sql)
    ground_monthly_trends: list[dict[str, Any]] = []
    if not gnd.empty:
        for (city, stype), grp in gnd.groupby(["city_name", "station_type"]):
            mk_res = _run_mk(grp["pm25"].tolist(), min_len=10)
            ground_monthly_trends.append({
                "city_name": str(city),
                "station_type": str(stype),
                "n_months": int(len(grp)),
                "span": f"{int(grp.iloc[0]['year'])}-{int(grp.iloc[0]['month']):02d}..{int(grp.iloc[-1]['year'])}-{int(grp.iloc[-1]['month']):02d}",
                "monthly_slope_ugm3_per_mo": mk_res["sens_slope"] if mk_res else None,
                "p_value": mk_res["p_value"] if mk_res else None,
                "trend": mk_res["trend"] if mk_res else "insufficient (<10 months)",
            })

    payload = {
        "satellite_annual_2005_2024": sat_annual_trends,
        "ground_monthly_2021_2026": ground_monthly_trends,
    }
    ARTIFACT_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


def load_trends() -> dict[str, Any]:
    if not ARTIFACT_PATH.exists():
        return compute_and_save()
    return json.loads(ARTIFACT_PATH.read_text(encoding="utf-8"))


if __name__ == "__main__":
    print(json.dumps(compute_and_save(), indent=2))
