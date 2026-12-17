"""Read-only MySQL connection helper and US EPA 2024 AQI utilities."""
from __future__ import annotations

import math
import os
import pathlib
from contextlib import contextmanager

import pandas as pd
import pymysql
from dotenv import load_dotenv

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = pathlib.Path(__file__).resolve().parent / "artifacts"
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

load_dotenv(ROOT_DIR / ".env")

# US EPA 2024 PM2.5 breakpoints (EPA-454/B-24-002; Hazardous ceiling = 325.4 ug/m3)
PM25_BREAKPOINTS = (
    (0.0, 9.0, 0, 50, 1, "Good", 0, 1, "Air quality is satisfactory."),
    (9.1, 35.4, 51, 100, 2, "Moderate", 0, 1, "Unusually sensitive people should reduce prolonged outdoor exertion."),
    (35.5, 55.4, 101, 150, 3, "Unhealthy for Sensitive Groups", 0, 0, "Sensitive groups should limit outdoor activity."),
    (55.5, 125.4, 151, 200, 4, "Unhealthy", 1, 0, "Everyone should reduce outdoor exertion; masks advised."),
    (125.5, 225.4, 201, 300, 5, "Very Unhealthy", 1, 0, "Avoid outdoor activity; schools should issue advisories."),
    (225.5, 325.4, 301, 500, 6, "Hazardous", 1, 0, "Stay indoors; emergency conditions."),
)


def get_db_config() -> dict:
    """Build pymysql config from environment / .env without hardcoded secrets."""
    password = os.getenv("MYSQL_PASSWORD")
    if not password:
        raise RuntimeError("MYSQL_PASSWORD is not set in environment or .env")
    return {
        "host": os.getenv("MYSQL_HOST", "127.0.0.1"),
        "port": int(os.getenv("MYSQL_PORT", "3306")),
        "user": os.getenv("MYSQL_USER", "root"),
        "password": password,
        "database": os.getenv("MYSQL_DATABASE", "air_dw"),
        "charset": "utf8mb4",
        "cursorclass": pymysql.cursors.DictCursor,
    }


@contextmanager
def get_conn():
    """Yield a read-only pymysql connection to air_dw."""
    conn = pymysql.connect(**get_db_config())
    try:
        yield conn
    finally:
        conn.close()


def query_df(sql: str, params: tuple | list | dict | None = None) -> pd.DataFrame:
    """Execute a read-only SELECT and return a DataFrame."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params or ())
            rows = cur.fetchall()
    return pd.DataFrame(rows)


def query_rows(sql: str, params: tuple | list | dict | None = None) -> list[dict]:
    """Execute a read-only SELECT and return a list of dicts."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params or ())
            return list(cur.fetchall())


def pm25_to_epa2024_aqi(conc: float) -> dict:
    """Compute US EPA 2024 AQI (including Beyond-the-AQI >325.4) matching SQL 06_load_facts.sql."""
    val = max(0.0, float(conc))
    trunc = math.floor(val * 10.0) / 10.0
    for c_low, c_high, i_low, i_high, cat_key, cat_name, is_unhealthy, is_safe, msg in PM25_BREAKPOINTS:
        if c_low <= trunc <= c_high or (i_high == 500 and trunc > c_high):
            aqi = int(round((i_high - i_low) / (c_high - c_low) * (trunc - c_low) + i_low))
            return {
                "aqi": aqi,
                "category_key": cat_key,
                "category_name": cat_name,
                "is_unhealthy_or_worse": bool(is_unhealthy),
                "is_safe_for_outdoor_exercise": bool(is_safe),
                "health_message": msg,
            }
    return {
        "aqi": 0,
        "category_key": 1,
        "category_name": "Good",
        "is_unhealthy_or_worse": False,
        "is_safe_for_outdoor_exercise": True,
        "health_message": "Air quality is satisfactory.",
    }
