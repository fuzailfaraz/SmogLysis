"""Low-cost -> Reference PM2.5 linear calibration on overlapping city-days (pure NumPy/Pandas)."""
from __future__ import annotations

import json
import math
from typing import Any

import numpy as np
import pandas as pd

from analytics.db import ARTIFACTS_DIR, query_df

ARTIFACT_PATH = ARTIFACTS_DIR / "calibration.json"
MIN_CALIBRATION_R2 = 0.50


def _fit_pair(df: pd.DataFrame) -> dict[str, Any]:
    x = df["low_cost"].to_numpy(dtype=float)
    y = df["reference"].to_numpy(dtype=float)
    x_mean = float(np.mean(x))
    y_mean = float(np.mean(y))
    dx = x - x_mean
    denom = float(np.dot(dx, dx))
    slope = float(np.dot(dx, y - y_mean) / denom) if denom > 1e-12 else 1.0
    intercept = y_mean - slope * x_mean

    pred = np.clip(slope * x + intercept, 0.0, 1000.0)
    ss_res = float(np.sum((y - pred) ** 2))
    ss_tot = float(np.sum((y - y_mean) ** 2))
    r2 = 1.0 - ss_res / ss_tot if ss_tot > 1e-12 else 0.0
    rmse_cal = math.sqrt(ss_res / len(y))
    rmse_raw = math.sqrt(float(np.mean((y - x) ** 2)))

    return {
        "n_overlap_days": int(len(df)),
        "first_overlap": str(df["full_date"].min()),
        "last_overlap": str(df["full_date"].max()),
        "slope": round(slope, 4),
        "intercept": round(intercept, 4),
        "r2": round(r2, 4),
        "rmse_calibrated": round(rmse_cal, 2),
        "rmse_raw": round(rmse_raw, 2),
        "mean_bias_raw": round(float(np.mean(x - y)), 2),
    }


def train_and_save() -> dict[str, Any]:
    """Fit per-city and pooled Low-cost -> Reference calibration models from vw_pm25_daily."""
    sql = """
        SELECT r.city_name, r.full_date, r.pm25_avg AS reference, l.pm25_avg AS low_cost
        FROM vw_pm25_daily r
        JOIN vw_pm25_daily l
          ON l.city_key = r.city_key AND l.date_key = r.date_key
         AND r.station_type = 'Reference' AND l.station_type = 'Low-cost'
        ORDER BY r.city_name, r.full_date
    """
    df = query_df(sql)
    if df.empty:
        raise RuntimeError("No overlapping Reference + Low-cost days found in vw_pm25_daily")

    pooled = _fit_pair(df)
    pooled["scope"] = "Pooled (Lahore + Islamabad + Karachi)"
    pooled["is_pooled_fallback"] = True
    pooled["usable_for_calibration"] = pooled["r2"] >= MIN_CALIBRATION_R2

    per_city: dict[str, Any] = {}
    for city, grp in df.groupby("city_name"):
        m = _fit_pair(grp)
        usable = m["r2"] >= MIN_CALIBRATION_R2
        m["scope"] = str(city)
        m["is_pooled_fallback"] = not usable
        m["usable_for_calibration"] = usable
        if not usable:
            m["quality_warning"] = (
                f"Low overlap R2 ({m['r2']:.2f} < {MIN_CALIBRATION_R2:.2f}); "
                "using pooled calibration fallback instead of city fit."
            )
        per_city[str(city)] = m

    payload = {
        "note": (
            "Model-estimated OLS calibration trained on overlapping complete city-days (>=18h). "
            f"Cities without Reference overlap or with R2 < {MIN_CALIBRATION_R2:.2f} "
            "use the pooled model as a flagged fallback."
        ),
        "min_r2_threshold": MIN_CALIBRATION_R2,
        "pooled": pooled,
        "per_city": per_city,
    }
    ARTIFACT_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


def load_calibration() -> dict[str, Any]:
    """Load saved calibration parameters (or train if missing / outdated schema)."""
    if not ARTIFACT_PATH.exists():
        return train_and_save()
    data = json.loads(ARTIFACT_PATH.read_text(encoding="utf-8"))
    if "min_r2_threshold" not in data:
        return train_and_save()
    return data


def apply_calibration(city_name: str, low_cost_pm25: float, cal: dict[str, Any] | None = None) -> tuple[float, bool]:
    """Return (calibrated_pm25, is_pooled_fallback) for a Low-cost reading."""
    cal = cal or load_calibration()
    params = cal["per_city"].get(city_name)
    is_fallback = params is None or not params.get("usable_for_calibration", params.get("r2", 0.0) >= MIN_CALIBRATION_R2)
    if is_fallback:
        params = cal["pooled"]
    est = params["slope"] * float(low_cost_pm25) + params["intercept"]
    return round(max(0.0, min(1000.0, est)), 2), is_fallback


if __name__ == "__main__":
    print(json.dumps(train_and_save(), indent=2))
