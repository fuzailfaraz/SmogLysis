"""Low-cost -> Reference PM2.5 linear calibration on overlapping city-days."""
from __future__ import annotations

import json
import math
from typing import Any

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_squared_error, r2_score

from analytics.db import ARTIFACTS_DIR, query_df

ARTIFACT_PATH = ARTIFACTS_DIR / "calibration.json"


def _fit_pair(df: pd.DataFrame) -> dict[str, Any]:
    x = df[["low_cost"]].to_numpy(dtype=float)
    y = df["reference"].to_numpy(dtype=float)
    reg = LinearRegression().fit(x, y)
    pred = np.clip(reg.predict(x), 0.0, 1000.0)
    return {
        "n_overlap_days": int(len(df)),
        "first_overlap": str(df["full_date"].min()),
        "last_overlap": str(df["full_date"].max()),
        "slope": round(float(reg.coef_[0]), 4),
        "intercept": round(float(reg.intercept_), 4),
        "r2": round(float(r2_score(y, pred)), 4),
        "rmse_calibrated": round(float(math.sqrt(mean_squared_error(y, pred))), 2),
        "rmse_raw": round(float(math.sqrt(mean_squared_error(y, df["low_cost"].to_numpy(dtype=float)))), 2),
        "mean_bias_raw": round(float((df["low_cost"] - df["reference"]).mean()), 2),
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

    per_city: dict[str, Any] = {}
    for city, grp in df.groupby("city_name"):
        m = _fit_pair(grp)
        m["scope"] = city
        m["is_pooled_fallback"] = False
        per_city[str(city)] = m

    payload = {
        "note": (
            "Model-estimated calibration trained on overlapping complete city-days (>=18h). "
            "Cities without Reference overlap use the pooled model as a flagged fallback."
        ),
        "pooled": pooled,
        "per_city": per_city,
    }
    ARTIFACT_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


def load_calibration() -> dict[str, Any]:
    """Load saved calibration parameters (or train if missing)."""
    if not ARTIFACT_PATH.exists():
        return train_and_save()
    return json.loads(ARTIFACT_PATH.read_text(encoding="utf-8"))


def apply_calibration(city_name: str, low_cost_pm25: float, cal: dict[str, Any] | None = None) -> tuple[float, bool]:
    """Return (calibrated_pm25, is_pooled_fallback) for a Low-cost reading."""
    cal = cal or load_calibration()
    params = cal["per_city"].get(city_name)
    is_fallback = params is None
    if is_fallback:
        params = cal["pooled"]
    est = params["slope"] * float(low_cost_pm25) + params["intercept"]
    return round(max(0.0, min(1000.0, est)), 2), is_fallback


if __name__ == "__main__":
    print(json.dumps(train_and_save(), indent=2))
