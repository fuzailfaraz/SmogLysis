"""Per-city What-If Smog Simulator using pure-NumPy Gradient Boosted Regression Trees."""
from __future__ import annotations

import json
from typing import Any

import numpy as np
import pandas as pd

from analytics.db import ARTIFACTS_DIR, pm25_to_epa2024_aqi, query_df

MODELS_PATH = ARTIFACTS_DIR / "simulator_models.json"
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


def _fit_tree(X: np.ndarray, r: np.ndarray, max_depth: int, min_samples_leaf: int) -> dict[str, Any]:
    """Fit one MSE regression tree using vectorized sorted prefix-sum split search."""
    n, p = X.shape
    if n < 2 * min_samples_leaf or max_depth == 0:
        return {"v": round(float(np.mean(r)), 4)}

    total_sum = float(np.sum(r))
    best_gain = 0.0
    best_feat = -1
    best_thresh = 0.0

    for j in range(p):
        xj = X[:, j]
        order = np.argsort(xj, kind="mergesort")
        xs = xj[order]
        rs = r[order]
        if xs[-1] - xs[0] <= 1e-12:
            continue

        csum = np.cumsum(rs)
        # Valid split indices where x changes and both halves satisfy min_samples_leaf
        valid = xs[min_samples_leaf - 1 : n - min_samples_leaf] != xs[min_samples_leaf : n - min_samples_leaf + 1]
        if not np.any(valid):
            continue

        idx = np.nonzero(valid)[0] + (min_samples_leaf - 1)
        left_n = idx + 1
        right_n = n - left_n
        left_sum = csum[idx]
        right_sum = total_sum - left_sum
        scores = (left_sum * left_sum) / left_n + (right_sum * right_sum) / right_n
        best_pos = int(np.argmax(scores))
        gain = float(scores[best_pos]) - (total_sum * total_sum) / n
        if gain > best_gain:
            best_gain = gain
            best_feat = j
            s_idx = int(idx[best_pos])
            best_thresh = 0.5 * (float(xs[s_idx]) + float(xs[s_idx + 1]))

    if best_feat < 0 or best_gain <= 1e-8:
        return {"v": round(float(np.mean(r)), 4)}

    mask = X[:, best_feat] <= best_thresh
    return {
        "f": best_feat,
        "t": round(best_thresh, 4),
        "l": _fit_tree(X[mask], r[mask], max_depth - 1, min_samples_leaf),
        "r": _fit_tree(X[~mask], r[~mask], max_depth - 1, min_samples_leaf),
    }


def _predict_tree_row(node: dict[str, Any], row: np.ndarray) -> float:
    while "v" not in node:
        node = node["l"] if row[node["f"]] <= node["t"] else node["r"]
    return float(node["v"])


def _predict_tree_batch(node: dict[str, Any], X: np.ndarray) -> np.ndarray:
    if "v" in node:
        return np.full(X.shape[0], float(node["v"]), dtype=float)
    out = np.empty(X.shape[0], dtype=float)
    mask = X[:, node["f"]] <= node["t"]
    if np.any(mask):
        out[mask] = _predict_tree_batch(node["l"], X[mask])
    if np.any(~mask):
        out[~mask] = _predict_tree_batch(node["r"], X[~mask])
    return out


def _fit_gbdt(
    X: np.ndarray,
    y: np.ndarray,
    n_trees: int = 80,
    lr: float = 0.08,
    max_depth: int = 4,
    min_samples_leaf: int = 10,
) -> dict[str, Any]:
    base = float(np.mean(y))
    pred = np.full(len(y), base, dtype=float)
    trees: list[dict[str, Any]] = []
    for _ in range(n_trees):
        resid = y - pred
        tree = _fit_tree(X, resid, max_depth=max_depth, min_samples_leaf=min_samples_leaf)
        pred += lr * _predict_tree_batch(tree, X)
        trees.append(tree)
    return {"base": round(base, 4), "lr": lr, "trees": trees}


def _predict_gbdt(model: dict[str, Any], X: np.ndarray) -> np.ndarray:
    pred = np.full(X.shape[0], float(model["base"]), dtype=float)
    lr = float(model["lr"])
    for tree in model["trees"]:
        pred += lr * _predict_tree_batch(tree, X)
    return np.clip(pred, 0.0, 1000.0)


def _r2(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    ss_res = float(np.sum((y_true - y_pred) ** 2))
    ss_tot = float(np.sum((y_true - np.mean(y_true)) ** 2))
    return 1.0 - ss_res / ss_tot if ss_tot > 1e-12 else 0.0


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
    """Train per-city pure-NumPy GBDT models and compute shuffled 5-fold + chronological holdout CV."""
    df = _load_training_frame()
    models: dict[str, Any] = {}
    metrics: dict[str, Any] = {}
    rng = np.random.default_rng(42)

    for city, grp in df.groupby("city_name"):
        grp = grp.sort_values("full_date").reset_index(drop=True)
        X = grp[FEATURE_COLS].to_numpy(dtype=float)
        y = grp["pm25_avg"].to_numpy(dtype=float)
        n = len(grp)

        # 5-fold cross-validation
        n_splits = 5 if n >= 250 else 3
        perm = rng.permutation(n)
        folds = np.array_split(perm, n_splits)
        oof = np.zeros(n, dtype=float)
        for val_idx in folds:
            tr_mask = np.ones(n, dtype=bool)
            tr_mask[val_idx] = False
            cv_model = _fit_gbdt(X[tr_mask], y[tr_mask])
            oof[val_idx] = _predict_gbdt(cv_model, X[val_idx])

        # Chronological tail holdout (last 20% of dates)
        split = int(n * 0.8)
        chrono_model = _fit_gbdt(X[:split], y[:split])
        chrono_pred = _predict_gbdt(chrono_model, X[split:])

        full_model = _fit_gbdt(X, y)
        mae = round(float(np.mean(np.abs(y - oof))), 2)
        nov_mask = grp["month"].isin([11, 12, 1]).to_numpy()
        nov_df = grp[nov_mask] if np.any(nov_mask) else grp

        models[str(city)] = {
            "gbdt": full_model,
            "mae": mae,
            "baseline_means": {k: round(float(v), 2) for k, v in grp[FEATURE_COLS].mean(numeric_only=True).to_dict().items()},
            "smog_season_defaults": {k: round(float(v), 2) for k, v in nov_df[FEATURE_COLS].mean(numeric_only=True).to_dict().items()},
        }
        metrics[str(city)] = {
            "n_days": int(n),
            "cv_folds": n_splits,
            "cv_r2": round(_r2(y, oof), 4),
            "cv_mae_ugm3": mae,
            "chrono_holdout_r2": round(_r2(y[split:], chrono_pred), 4),
            "chrono_holdout_mae_ugm3": round(float(np.mean(np.abs(y[split:] - chrono_pred))), 2),
            "mean_pm25": round(float(np.mean(y)), 1),
        }

    MODELS_PATH.write_text(json.dumps(models), encoding="utf-8")
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


def load_models() -> tuple[dict[str, Any], dict[str, Any]]:
    if not MODELS_PATH.exists() or not METRICS_PATH.exists():
        train_and_save()
    return (
        json.loads(MODELS_PATH.read_text(encoding="utf-8")),
        json.loads(METRICS_PATH.read_text(encoding="utf-8")),
    )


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
    vec = np.array([
        float(avg_temp),
        float(avg_humidity),
        float(avg_wind),
        float(rain_mm),
        float(foggy_hours),
        float(inversion_hours),
        float(base_fire_pk) * scale,
        float(base_fire_in) * scale,
        float(month),
        1.0 if month in (10, 11, 12, 1) else 0.0,
        1.0 if month in (10, 11) else 0.0,
        float(is_weekend),
        float(is_ramadan),
        float(is_eid),
        float(is_smog_emergency),
        float(is_reference),
    ], dtype=float)

    gbdt = models[city_name]["gbdt"]
    raw_pred = float(gbdt["base"]) + float(gbdt["lr"]) * sum(_predict_tree_row(t, vec) for t in gbdt["trees"])
    pred_pm25 = float(np.clip(raw_pred, 0.0, 1000.0))
    mae = float(models[city_name]["mae"])
    epa = pm25_to_epa2024_aqi(pred_pm25)
    est_safe_hours_pct = round(max(0.0, min(100.0, 100.0 * (35.4 / max(pred_pm25, 1.0)) ** 0.7)), 1) if pred_pm25 > 35.4 else 100.0

    # Consistency warning if user pairs warm weather with high thermal inversion proxy hours
    consistency_note = None
    if avg_temp > 15.0 and inversion_hours >= 6:
        consistency_note = (
            f"Note: air_dw defines inversion proxy hours at <= 10°C & <= 5 km/h wind; "
            f"setting {avg_temp:.1f}°C with {inversion_hours} inversion hours mixes warm daytime temp with cold-night proxy."
        )

    return {
        "is_model_estimate": True,
        "city_name": city_name,
        "predicted_pm25": round(pred_pm25, 1),
        "uncertainty_mae": mae,
        "band_low": round(max(0.0, pred_pm25 - mae), 1),
        "band_high": round(min(1000.0, pred_pm25 + mae), 1),
        "estimated_safe_hours_pct": est_safe_hours_pct,
        "cv_metrics": metrics[city_name],
        "consistency_note": consistency_note,
        **epa,
    }


if __name__ == "__main__":
    print(json.dumps(train_and_save(), indent=2))
