"""STEP 1 - ACQUIRE DATA (no database needed).
Downloads raw API responses into data/raw/<source>/ (never overwritten = your cache against rate limits),
then flattens them into data/csv/*.csv, which sql/02_load_staging.sql loads into MySQL.

  python extract.py raw     # download only
  python extract.py csv     # flatten raw files to CSV only
  python extract.py all     # both

Env (.env or shell): OPENAQ_API_KEY, FIRMS_MAP_KEY      pip install requests pandas python-dotenv
"""
import os, sys, json, time, math, gzip, asyncio, pathlib, datetime as dt
import xml.etree.ElementTree as ET
import pandas as pd

try:
    import requests as _http
except ImportError:
    import httpx as _http_mod

    class _HttpxCompat:
        def __init__(self):
            self._client = _http_mod.Client(timeout=90, follow_redirects=True)

        def get(self, url, headers=None, params=None, timeout=90):
            return self._client.get(url, headers=headers, params=params, timeout=timeout)

    _http = _HttpxCompat()

try:
    from dotenv import load_dotenv
    load_dotenv(pathlib.Path(__file__).resolve().parent / ".env")
except ImportError:
    pass

OPENAQ_KEY = os.getenv("OPENAQ_API_KEY")
FIRMS_KEY = os.getenv("FIRMS_MAP_KEY")
START = os.getenv("EXTRACT_START", "2021-01-01")
END = os.getenv("EXTRACT_END", "2026-11-30")
RAW = pathlib.Path(os.getenv("EXTRACT_RAW_DIR", "data/raw"))
CSV = pathlib.Path(os.getenv("EXTRACT_CSV_DIR", "data/csv"))

CITIES = {
    "Islamabad": (33.68, 73.05), "Rawalpindi": (33.60, 73.04), "Lahore": (31.52, 74.36),
    "Faisalabad": (31.45, 73.14), "Karachi": (24.86, 67.00), "Peshawar": (34.02, 71.52),
    "Multan": (30.18, 71.42), "Gujranwala": (32.19, 74.19), "Quetta": (30.18, 66.98),
}
_env_pol = os.getenv("EXTRACT_POLLUTANTS")
POLLUTANTS = set(_env_pol.split(",")) if _env_pol else {"pm25", "pm10", "no2", "so2", "co", "o3"}
WX_VARS = [
    "temperature_2m", "relative_humidity_2m", "dew_point_2m", "precipitation",
    "pressure_msl", "wind_speed_10m", "wind_direction_10m", "cloud_cover",
]
FIRE_REGIONS = {
    "Punjab_PK": (69.9, 29.3, 74.6, 34.0),
    "Punjab_Haryana_IN": (74.6, 29.0, 77.0, 32.6),
}  # W,S,E,N
SAT_CSV = RAW / "satellite" / "pk_city_monthly_final.csv"
SAT_COLMAP = {}  # TODO: {your_csv_column: "city"|"year"|"month"|"pm25"|"aod"|"no2"|"rain_mm"|"pollution_index"}


def get(url, headers=None, params=None, tries=6):
    for i in range(tries):
        try:
            r = _http.get(url, headers=headers, params=params, timeout=90)
        except Exception as exc:
            if i == tries - 1:
                raise
            wait = min(60, 2 ** i)
            print(f"network retry in {wait}s ({exc})", flush=True)
            time.sleep(wait)
            continue
        if r.status_code == 429:
            reset = int(float(r.headers.get("x-ratelimit-reset", 60)))
            wait = max(5, min(65, reset + 1))
            print(f"429 rate-limit, sleeping {wait}s...", flush=True)
            time.sleep(wait)
            continue
        if r.status_code == 408 or r.status_code >= 500:
            wait = min(60, 2 ** i)
            print(f"HTTP {r.status_code}, retrying in {wait}s...", flush=True)
            time.sleep(wait)
            continue
        r.raise_for_status()
        # Proactive pacing for OpenAQ v3 (60 req/min limit)
        rem = r.headers.get("x-ratelimit-remaining")
        if rem is not None and float(rem) <= 2:
            reset = int(float(r.headers.get("x-ratelimit-reset", 60)))
            wait = max(1, min(65, reset + 1))
            print(f"openaq quota near 0, sleeping {wait}s...", flush=True)
            time.sleep(wait)
        return r
    raise RuntimeError(f"failed after retries: {url}")


def km(lat1, lon1, lat2, lon2):
    p = math.pi / 180
    a = (
        math.sin((lat2 - lat1) * p / 2) ** 2
        + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2
    )
    return 12742 * math.asin(math.sqrt(a))


def nearest_city_km(lat, lon):
    return min(km(lat, lon, *xy) for xy in CITIES.values())


def _normalize_utc(ts_str):
    s = ts_str.strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    parsed = dt.datetime.fromisoformat(s)
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(dt.timezone.utc)
    return parsed.strftime("%Y-%m-%d %H:%M:%S")


# ------------------------- DOWNLOAD -------------------------
def raw_openaq():
    if not OPENAQ_KEY:
        raise RuntimeError("OPENAQ_API_KEY is not set in environment or .env")
    out = RAW / "openaq"
    out.mkdir(parents=True, exist_ok=True)
    H = {"X-API-Key": OPENAQ_KEY}
    loc_file = out / "locations.json"
    if loc_file.exists():
        locs = json.loads(loc_file.read_text(encoding="utf-8"))
    else:
        locs, page = [], 1
        while True:
            j = get("https://api.openaq.org/v3/locations", H, {"iso": "PK", "limit": 1000, "page": page}).json()
            locs += j["results"]
            if len(j["results"]) < 1000:
                break
            page += 1
        loc_file.write_text(json.dumps(locs), encoding="utf-8")

    for loc in locs:
        co = loc.get("coordinates") or {}
        if "latitude" not in co or nearest_city_km(co["latitude"], co["longitude"]) > 40:
            continue
        dt_first = ((loc.get("datetimeFirst") or {}).get("utc") or "")[:10]
        dt_last = ((loc.get("datetimeLast") or {}).get("utc") or "")[:10]
        if not dt_last or dt_last < START:
            continue
        if dt_first and dt_first > END:
            continue
        for s in loc.get("sensors", []):
            if s["parameter"]["name"] not in POLLUTANTS:
                continue
            f = out / f"{loc['id']}_{s['id']}.json"
            if f.exists():
                continue
            y0 = max(int(START[:4]), int(dt_first[:4])) if dt_first else int(START[:4])
            y1 = min(int(END[:4]), int(dt_last[:4])) if dt_last else int(END[:4])
            part = out / f"{loc['id']}_{s['id']}.part.json"
            if part.exists():
                state = json.loads(part.read_text(encoding="utf-8"))
                if "year" in state:
                    rows, cur_y, page = state["rows"], state["year"], state["next_page"]
                else:
                    rows, cur_y, page = [], y0, 1
            else:
                rows, cur_y, page = [], y0, 1
            for yr in range(cur_y, y1 + 1):
                s_dt = f"{START}T00:00:00Z" if yr == int(START[:4]) else f"{yr}-01-01T00:00:00Z"
                e_dt = f"{END}T23:59:59Z" if yr == int(END[:4]) else f"{yr}-12-31T23:59:59Z"
                p = page if yr == cur_y else 1
                while True:
                    j = get(
                        f"https://api.openaq.org/v3/sensors/{s['id']}/hours",
                        H,
                        {"datetime_from": s_dt, "datetime_to": e_dt, "limit": 1000, "page": p},
                    ).json()
                    res = j.get("results", [])
                    rows += res
                    if len(res) < 1000:
                        break
                    p += 1
                    part.write_text(json.dumps({"rows": rows, "year": yr, "next_page": p}), encoding="utf-8")
                    time.sleep(0.05)
                part.write_text(json.dumps({"rows": rows, "year": yr + 1, "next_page": 1}), encoding="utf-8")
            meta = {
                "id": loc["id"],
                "name": loc.get("name"),
                "provider": (loc.get("provider") or {}).get("name"),
                "is_monitor": loc.get("isMonitor"),
                "lat": co["latitude"],
                "lon": co["longitude"],
            }
            f.write_text(json.dumps({"location": meta, "sensor": s, "results": rows}), encoding="utf-8")
            if part.exists():
                part.unlink()
            print("openaq", f.name, len(rows), flush=True)


def raw_openaq_s3():
    """Download OpenAQ historical data from the public AWS S3 bulk archive (no rate limits)."""
    import httpx as _httpx

    if not OPENAQ_KEY:
        raise RuntimeError("OPENAQ_API_KEY is not set in environment or .env")
    oaq_dir = RAW / "openaq"
    oaq_dir.mkdir(parents=True, exist_ok=True)
    loc_file = oaq_dir / "locations.json"
    if loc_file.exists():
        locs = json.loads(loc_file.read_text(encoding="utf-8"))
    else:
        H = {"X-API-Key": OPENAQ_KEY}
        locs, page = [], 1
        while True:
            j = get("https://api.openaq.org/v3/locations", H, {"iso": "PK", "limit": 1000, "page": page}).json()
            locs += j["results"]
            if len(j["results"]) < 1000:
                break
            page += 1
        loc_file.write_text(json.dumps(locs), encoding="utf-8")

    s3_dir = RAW / "openaq_s3"
    s3_dir.mkdir(parents=True, exist_ok=True)
    tasks_meta = []
    start_yr, end_yr = int(START[:4]), int(END[:4])
    for loc in locs:
        co = loc.get("coordinates") or {}
        if "latitude" not in co or nearest_city_km(co["latitude"], co["longitude"]) > 40:
            continue
        dt_first = ((loc.get("datetimeFirst") or {}).get("utc") or "")[:10]
        dt_last = ((loc.get("datetimeLast") or {}).get("utc") or "")[:10]
        if not dt_last or dt_last < START or (dt_first and dt_first > END):
            continue
        if not any(s["parameter"]["name"] in POLLUTANTS for s in loc.get("sensors", [])):
            continue
        y0 = max(start_yr, int(dt_first[:4])) if dt_first else start_yr
        y1 = min(end_yr, int(dt_last[:4]))
        for y in range(y0, y1 + 1):
            tasks_meta.append((loc["id"], y))

    async def _run():
        ns = {"s3": "http://s3.amazonaws.com/doc/2006-03-01/"}

        async def _get(ac, url, params=None, tries=10):
            for t in range(tries):
                try:
                    r = await ac.get(url, params=params)
                    if r.status_code >= 500 or r.status_code == 429:
                        await asyncio.sleep(min(30, 0.5 * (2 ** t)))
                        continue
                    r.raise_for_status()
                    return r
                except Exception:
                    if t == tries - 1:
                        raise
                    await asyncio.sleep(min(30, 0.5 * (2 ** t)))

        async def _dl_loc_year(ac, sem, lid, year):
            out = s3_dir / f"{lid}_{year}.csv.gz"
            if out.exists():
                return 0
            keys, token = [], None
            while True:
                params = {"list-type": "2", "prefix": f"records/csv.gz/locationid={lid}/year={year}/"}
                if token:
                    params["continuation-token"] = token
                r = await _get(ac, "https://openaq-data-archive.s3.amazonaws.com/", params=params)
                root = ET.fromstring(r.text)
                for el in root.findall(".//s3:Contents", ns):
                    k = el.find("s3:Key", ns).text
                    if k.endswith(".csv.gz"):
                        keys.append(k)
                trunc = root.find("s3:IsTruncated", ns)
                if trunc is not None and trunc.text == "true":
                    token = root.find("s3:NextContinuationToken", ns).text
                else:
                    break
            if not keys:
                with gzip.open(out, "wt", encoding="utf-8", newline="\n") as gz:
                    gz.write("location_id,sensors_id,location,datetime,lat,lon,parameter,units,value\n")
                return 0

            async def _fetch(k):
                async with sem:
                    resp = await _get(ac, "https://openaq-data-archive.s3.amazonaws.com/" + k)
                    return gzip.decompress(resp.content).decode("utf-8", errors="replace")

            texts = await asyncio.gather(*(_fetch(k) for k in keys))
            header, lines_out = None, []
            for txt in texts:
                lines = txt.splitlines()
                if not lines:
                    continue
                if header is None:
                    header = lines[0]
                    lines_out.append(header)
                lines_out.extend(lines[1:])
            tmp = s3_dir / f"{lid}_{year}.csv.gz.tmp"
            with gzip.open(tmp, "wt", encoding="utf-8", newline="\n") as gz:
                gz.write("\n".join(lines_out) + "\n")
            tmp.replace(out)
            return len(keys)

        sem = asyncio.Semaphore(25)
        total_files = 0
        t0 = time.time()
        limits = _httpx.Limits(max_connections=30, max_keepalive_connections=25)
        async with _httpx.AsyncClient(timeout=45, limits=limits) as ac:
            for i in range(0, len(tasks_meta), 20):
                batch = tasks_meta[i : i + 20]
                res = await asyncio.gather(*(_dl_loc_year(ac, sem, lid, y) for lid, y in batch))
                total_files += sum(res)
                print(
                    f"openaq_s3 batch {i + len(batch)}/{len(tasks_meta)}: +{sum(res)} files (total={total_files:,}) in {time.time()-t0:.1f}s",
                    flush=True,
                )

    asyncio.run(_run())


def raw_openmeteo():
    out = RAW / "openmeteo"
    out.mkdir(parents=True, exist_ok=True)
    start_year = int(START[:4])
    end_year = int(END[:4])
    for city, (lat, lon) in CITIES.items():
        for y in range(start_year, end_year + 1):
            f = out / f"{city}_{y}.json"
            if f.exists():
                continue
            s_date = START if y == start_year else f"{y}-01-01"
            e_date = END if y == end_year else f"{y}-12-31"
            r = get(
                "https://archive-api.open-meteo.com/v1/archive",
                params=dict(
                    latitude=lat,
                    longitude=lon,
                    start_date=s_date,
                    end_date=e_date,
                    hourly=",".join(WX_VARS),
                    timezone="Asia/Karachi",
                ),
            )
            f.write_text(r.text, encoding="utf-8")
            print("openmeteo", f.name, flush=True)
            time.sleep(0.5)


def raw_firms():
    if not FIRMS_KEY:
        raise RuntimeError("FIRMS_MAP_KEY is not set in environment or .env")
    out = RAW / "firms"
    out.mkdir(parents=True, exist_ok=True)
    d, end, today = dt.date.fromisoformat(START), dt.date.fromisoformat(END), dt.date.today()
    while d <= end:
        age_days = (today - d).days
        src = "VIIRS_SNPP_NRT" if age_days < 105 else "VIIRS_SNPP_SP"  # SP archive lags ~3.5 months
        for name, (w, s, e, n) in FIRE_REGIONS.items():
            f = out / f"{name}_{d}.csv"
            if f.exists():
                continue
            r = get(f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{FIRMS_KEY}/{src}/{w},{s},{e},{n}/5/{d}")
            txt = r.text
            # Fallback to NRT near the SP lag boundary if SP has only the header
            if src == "VIIRS_SNPP_SP" and age_days < 130 and txt.startswith("latitude") and len(txt.splitlines()) <= 1:
                r_nrt = get(
                    f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{FIRMS_KEY}/VIIRS_SNPP_NRT/{w},{s},{e},{n}/5/{d}"
                )
                if r_nrt.text.startswith("latitude") and len(r_nrt.text.splitlines()) > 1:
                    txt = r_nrt.text
            if txt.startswith("latitude"):
                f.write_text(txt, encoding="utf-8")
                if d.day <= 5:
                    print("firms", name, d, len(txt.splitlines()) - 1, flush=True)
            else:
                print("firms: bad response", name, d, txt[:80], flush=True)
            time.sleep(0.15)
        d += dt.timedelta(days=5)


# ------------------------- FLATTEN TO CSV -------------------------
def write(df, name):
    CSV.mkdir(parents=True, exist_ok=True)
    p = CSV / name
    df.to_csv(p, index=False, lineterminator="\n", encoding="utf-8")
    print(f"{p.resolve()}  rows={len(df)}", flush=True)


def csv_openaq():
    cols = [
        "location_id", "sensor_id", "location_name", "provider", "is_monitor", "lat", "lon",
        "parameter", "unit", "ts_utc", "value", "observed_count", "expected_count",
    ]
    s3_files = sorted((RAW / "openaq_s3").glob("*.csv.gz")) if (RAW / "openaq_s3").exists() else []
    if s3_files:
        loc_file = RAW / "openaq" / "locations.json"
        loc_meta = {}
        if loc_file.exists():
            for l in json.loads(loc_file.read_text(encoding="utf-8")):
                co = l.get("coordinates") or {}
                loc_meta[l["id"]] = (
                    l.get("name"),
                    (l.get("provider") or {}).get("name"),
                    int(bool(l.get("isMonitor"))),
                    co.get("latitude"),
                    co.get("longitude"),
                )
        parts = []
        for f in s3_files:
            df = pd.read_csv(f)
            if df.empty:
                continue
            df = df[df["parameter"].isin(POLLUTANTS)].copy()
            if df.empty:
                continue
            ts = pd.to_datetime(df["datetime"], utc=True, errors="coerce")
            df = df[ts.notna()].copy()
            df["ts_utc"] = ts[ts.notna()].dt.floor("h").dt.strftime("%Y-%m-%d %H:%M:%S")
            df = df[(df["ts_utc"] >= f"{START} 00:00:00") & (df["ts_utc"] <= f"{END} 23:59:59")]
            if df.empty:
                continue
            # Separate valid readings from negative sentinels when sub-hourly readings mix in an hour
            df["val_clean"] = df["value"].where(df["value"] >= 0)
            grp = df.groupby(["location_id", "sensors_id", "parameter", "units", "ts_utc"], as_index=False).agg(
                val_clean=("val_clean", "mean"),
                val_raw=("value", "mean"),
                observed_count=("value", "count"),
                lat_csv=("lat", "first"),
                lon_csv=("lon", "first"),
                loc_csv=("location", "first"),
            )
            grp["value"] = grp["val_clean"].where(grp["val_clean"].notna(), grp["val_raw"])
            meta_series = grp["location_id"].map(loc_meta)
            grp["location_name"] = [m[0] if m else lc for m, lc in zip(meta_series, grp["loc_csv"])]
            grp["provider"] = [m[1] if m else "OpenAQ" for m in meta_series]
            grp["is_monitor"] = [m[2] if m else 0 for m in meta_series]
            grp["lat"] = [m[3] if (m and m[3] is not None) else la for m, la in zip(meta_series, grp["lat_csv"])]
            grp["lon"] = [m[4] if (m and m[4] is not None) else lo for m, lo in zip(meta_series, grp["lon_csv"])]
            grp["expected_count"] = pd.array([1 if im == 1 else pd.NA for im in grp["is_monitor"]], dtype="Int64")
            grp["observed_count"] = grp["observed_count"].astype("Int64")
            grp["location_id"] = grp["location_id"].astype("Int64")
            grp["sensors_id"] = grp["sensors_id"].astype("Int64")
            grp["is_monitor"] = grp["is_monitor"].astype("Int64")
            grp = grp.rename(columns={"sensors_id": "sensor_id", "units": "unit"})
            parts.append(grp[cols])
        out_df = pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=cols)
        write(out_df, "openaq_hourly.csv")
        return

    rows = []
    for f in sorted((RAW / "openaq").glob("*_*.json")):
        if f.name.endswith(".part.json"):
            continue
        j = json.loads(f.read_text(encoding="utf-8"))
        L, S = j["location"], j["sensor"]
        for r in j["results"]:
            cov = r.get("coverage") or {}
            rows.append((
                L["id"], S["id"], L["name"], L["provider"], int(bool(L["is_monitor"])), L["lat"], L["lon"],
                S["parameter"]["name"], S["parameter"]["units"],
                _normalize_utc(r["period"]["datetimeFrom"]["utc"]), r["value"],
                cov.get("observedCount"), cov.get("expectedCount"),
            ))
    write(pd.DataFrame(rows, columns=cols), "openaq_hourly.csv")


def csv_weather():
    parts = []
    for f in sorted((RAW / "openmeteo").glob("*.json")):
        w = pd.DataFrame(json.loads(f.read_text(encoding="utf-8"))["hourly"]).rename(columns={"time": "ts_local"})
        w["ts_local"] = w["ts_local"].str.replace("T", " ") + ":00"
        city_name = f.name.rsplit("_", 1)[0]
        w.insert(0, "city_name", city_name)
        parts.append(w)
    if parts:
        write(pd.concat(parts, ignore_index=True)[["city_name", "ts_local"] + WX_VARS], "weather_hourly.csv")
    else:
        write(pd.DataFrame(columns=["city_name", "ts_local"] + WX_VARS), "weather_hourly.csv")


def csv_fire():
    fs = []
    for f in sorted((RAW / "firms").glob("*.csv")):
        df = pd.read_csv(f, dtype={"acq_time": str})
        if not df.empty:
            fs.append(df)
    cols = ["latitude", "longitude", "bright_ti4", "acq_date", "acq_time", "satellite", "confidence", "frp", "daynight"]
    if fs:
        fd = pd.concat(fs, ignore_index=True).drop_duplicates(["latitude", "longitude", "acq_date", "acq_time", "satellite"])
        write(fd[cols], "fire_hotspots.csv")
    else:
        write(pd.DataFrame(columns=cols), "fire_hotspots.csv")


def csv_calendar_and_satellite():
    CSV.mkdir(parents=True, exist_ok=True)
    cal = CSV / "calendar.csv"
    if not cal.exists():
        cal.write_text("event_name,event_type,start_date,end_date,source_link\n", encoding="utf-8")
        print("created EMPTY template", cal, "- fill it by hand (one row per event, with a source link)")
    sat = CSV / "satellite_monthly.csv"
    if SAT_CSV.exists():
        s = pd.read_csv(SAT_CSV)
        if SAT_COLMAP:
            s = s.rename(columns=SAT_COLMAP)
        if "year" not in s.columns and "month" in s.columns:
            dt_m = pd.to_datetime(s["month"])
            s["year"] = dt_m.dt.year
            s["month"] = dt_m.dt.month
        if "pollution_index" not in s.columns:
            s["pollution_index"] = pd.NA
        write(s[["city", "year", "month", "pm25", "aod", "no2", "rain_mm", "pollution_index"]], "satellite_monthly.csv")
    elif not sat.exists():
        sat.write_text("city,year,month,pm25,aod,no2,rain_mm,pollution_index\n", encoding="utf-8")
        print("satellite: empty template written (place pk_city_monthly_final.csv under data/raw/satellite/ to fill it)")


if __name__ == "__main__":
    step = sys.argv[1] if len(sys.argv) > 1 else "all"
    if step in ("raw", "all"):
        raw_openmeteo()
        raw_firms()
        raw_openaq_s3()
    if step in ("csv", "all"):
        csv_openaq()
        csv_weather()
        csv_fire()
        csv_calendar_and_satellite()
    elif step == "sat":
        csv_calendar_and_satellite()
