"""Per-city What-If Smog Simulator trained read-only on air_dw weather + fire + calendar."""
from __future__ import annotations

import json
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import KFold, cross_val_predict

from analytics.db import ARTIFACTS_DIR, pm25_to_epa2024_aqi, query_df

MODELS_PATH = ARTIFACTS_DIR / "simulator_models.joblib"
METRICS_PATH = ARTIFACTS_DIR / "simulator_metrics.json"

FEATURE_COLS = [
    "avg_temp",
    "avg_humidity",
    "avg_wind",
    "rain_mm",
    "foggy_hours",
    "inversion_hours",
    "fire_pk",
    "fire_in",
    "month",
    "is_smog_season",
    "is_stubble_period",
    "is_weekend",
    "is_ramadan",
    "is_eid",
    "is_smog_emergency",
    "is_reference",
]


def _load_training_frame() -> pd.DataFrame:
    sql = """
        SELECT a.city_name, a.full_date, a.pm25_avg,
               IF(a.station_type = 'Reference', 1, 0) AS is_reference,
               w.avg_temp, w.avg_humidity, w.avg_wind, w.rain_mm, w.foggy_hours, w.inversion_hours,
               d.month, d.is_smog_season, d.is_stubble_period, d.is_weekend,
               d.is_ramadan, d.is_eid, d.is_smog_emergency,
               COALESCE(fpk.hotspot_count, 0) AS fire_pk,
               COALESCE(fin.hotspot_count, 0) AS fire_in
        FROM vw_city_pm25_daily a
        JOIN (
            SELECT city_key, date_key,
                   AVG(temperature) AS avg_temp, AVG(humidity) AS avg_humidity,
                   AVG(wind_speed) AS avg_wind, SUM(rain_mm) AS rain_mm,
                   SUM(is_foggy) AS foggy_hours, SUM(is_inversion_proxy) AS inversion_hours
            FROM fact_weather_hourly GROUP BY city_key, date_key
        ) w ON w.city_key = a.city_key AND w.date_key = a.date_key
        JOIN dim_date d ON d.date_key = a.date_key
        LEFT JOIN (
            SELECT ff.date_key, ff.hotspot_count
            FROM fact_fire_daily ff
            JOIN dim_fire_region r ON r.region_key = ff.region_key AND r.region_name = 'Punjab_PK'
        ) fpk ON fpk.date_key = a.date_key
        LEFT JOIN (
            SELECT ff.date_key, ff.hotspot_count
            FROM fact_fire_daily ff
            JOIN dim_fire_region r ON r.region_key = ff.region_key AND r.region_name = 'Punjab_Haryana_IN'
        ) fin ON fin.date_key = a.date_key
        ORDER BY a.city_name, a.full_date
    """
    return query_df(sql)


def train_and_save() -> dict[str, Any]:
    """Train per-city HistGradientBoostingRegressor models and export 5-fold CV metrics."""
    df = _load_training_frame()
    models: dict[str, Any] = {}
    metrics: dict[str, Any] = {}

    for city, grp in df.groupby("city_name"):
        X = grp[FEATURE_COLS].astype(float)
        y = grp["pm25_avg"].astype(float)
        reg = HistGradientBoostingRegressor(max_iter=150, max_depth=5, learning_rate=0.06, random_state=42)
        n_splits = 5 if len(grp) >= 250 else 3
        kf = KFold(n_splits=n_splits, shuffle=True, random_state=42)
        oof = np.clip(cross_val_predict(reg, X, y, cv=kf), 0.0, 1000.0)
        reg.fit(X, y)

        models[str(city)] = {
            "model": reg,
            "baseline_means": X.mean(numeric_only=True).to_dict(),
            "mae": round(float(mean_absolute_error(y, oof)), 2),
        }
        metrics[str(city)] = {
            "n_days": int(len(grp)),
            "cv_folds": n_splits,
            "cv_r2": round(float(r2_score(y, oof)), 4),
            "cv_mae_ugm3": round(float(mean_absolute_error(y, oof)), 2),
            "mean_pm25": round(float(y.mean()), 1),
        }

    joblib.dump(models, MODELS_PATH)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


def load_models() -> tuple[dict[str, Any], dict[str, Any]]:
    if not MODELS_PATH.exists() or not METRICS_PATH.exists():
        train_and_save()
    return joblib.load(MODELS_PATH), json.loads(METRICS_PATH.read_text(encoding="utf-8"))


def simulate_what_if(
    city_name: str,
    avg_temp: float,
    avg_humidity: float,
    avg_wind: float,
    rain_mm: float,
    foggy_hours: int,
    inversion_hours: int,
    fire_reduction_pct: float = 0.0,
    month: int = 11,
    is_smog_emergency: int = 0,
    is_eid: int = 0,
    is_ramadan: int = 0,
    is_weekend: int = 0,
    is_reference: int = 1,
    base_fire_pk: float = 120.0,
    base_fire_in: float = 250.0,
) -> dict[str, Any]:
    """Predict daily PM2.5 + US EPA 2024 AQI + uncertainty band under user-adjusted conditions."""
    models, metrics = load_models()
    if city_name not in models:
        raise ValueError(f"No trained simulator model for city '{city_name}' (available: {sorted(models)})")

    scale = max(0.0, 1.0 - float(fire_reduction_pct) / 100.0)
    row = pd.DataFrame([{
        "avg_temp": float(avg_temp),
        "avg_humidity": float(avg_humidity),
        "avg_wind": float(avg_wind),
        "rain_mm": float(rain_mm),
        "foggy_hours": float(foggy_hours),
        "inversion_hours": float(inversion_hours),
        "fire_pk": float(base_fire_pk) * scale,
        "fire_in": float(base_fire_in) * scale,
        "month": int(month),
        "is_smog_season": 1 if month in (10, 11, 12, 1) else 0,
        "is_stubble_period": 1 if month in (10, 11) else 0,
        "is_weekend": int(is_weekend),
        "is_ramadan": int(is_ramadan),
        "is_eid": int(is_eid),
        "is_smog_emergency": int(is_smog_emergency),
        "is_reference": int(is_reference),
    }])[FEATURE_COLS]

    pred_pm25 = float(np.clip(models[city_name]["model"].predict(row)[0], 0.0, 1000.0))
    mae = float(models[city_name]["mae"])
    epa = pm25_to_epa2024_aqi(pred_pm25)
    # Approximate safe hours % from category / concentration ratio (model estimate, not a measured count)
    est_safe_hours_pct = round(max(0.0, min(100.0, 100.0 * (35.4 / max(pred_pm25, 1.0)) ** 0.7)), 1) if pred_pm25 > 35.4 else 100.0

    return {
        "is_model_estimate": True,
        "city_name": city_name,
        "predicted_pm25": round(pred_pm25, 1),
        "uncertainty_mae": mae,
        "band_low": round(max(0.0, pred_pm25 - mae), 1),
        "band_high": round(min(1000.0, pred_pm25 + mae), 1),
        "estimated_safe_hours_pct": est_safe_hours_pct,
        "cv_metrics": metrics[city_name],
        **epa,
    }


if __name__ == "__main__":
    print(json.dumps(train_and_save(), indent=2))
