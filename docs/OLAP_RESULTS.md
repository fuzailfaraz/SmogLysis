# OLAP Operations & Query Results (`sql/08_olap_operations.sql`)

> **Execution environment:** MySQL `8.0.46` (`air_dw`, post-`07_views.sql` and Phase 0 fixes). All 29 query blocks in `sql/08_olap_operations.sql` executed with **0 errors and 0 warnings**.
> **Coverage caveats:** Per [COVERAGE.md](COVERAGE.md), `Reference` monitors exist only in 4 cities (Islamabad, Karachi, Lahore, Peshawar) and stop in 2025–2026 (`2025-03-04` for Lahore/Karachi, `2025-03-25` for Peshawar, `2026-02-16` for Islamabad). Five cities (Faisalabad, Rawalpindi, Gujranwala, Multan, Quetta) have `Low-cost` sensors only starting May/June 2025. `no2`, `so2`, `co`, `o3` have `0` rows; `fact_satellite_monthly` has `0` rows; NASA FIRMS ends `2026-11-02`.

---

## 8.1 ROLL-UP (`WITH ROLLUP` & Hierarchy Roll-Up)

- **OLAP Operation:** Roll-Up (`city -> year -> season` with `GROUPING()` subtotals; `hour -> day/month -> season` for Lahore).
- **SQL:** `sql/08_olap_operations.sql` §8.1 (filtered to `station_type = 'Reference'`).
- **Observed Results:**
  - **`WITH ROLLUP` (`99` rows):** Grand total across all 4 Reference cities (`2021`–`2026-02`) = **`81.9 µg/m³`** across `4,191` complete city-days.
  - **Lahore Reference roll-up (`40` rows):**
    - *Hourly:* Peaks at `08:00` (**`164.0 µg/m³`**) and `01:00`–`07:00` (`161.4`–`163.7`), dips in afternoon `16:00` (**`95.3 µg/m³`**).
    - *Monthly:* Lowest in August (**`48.6`**) and July (**`52.6`**); highest in November (**`289.9`**) and December (**`283.1`**).
    - *Seasonal:* Winter **`229.6`** > Autumn **`187.3`** > Spring **`85.1`** > Summer **`60.4 µg/m³`**.
- **Plain-English Reading:** PM2.5 in Lahore follows a sharp diurnal U-curve (trapped overnight and during morning rush, dispersing in afternoon boundary-layer mixing) and a 3.8x Winter-to-Summer seasonal swing.

---

## 8.2 DRILL-DOWN (`Lahore`, `@yr = 2024`, `@mon = 12`, `@day = '2024-12-10'`)

- **OLAP Operation:** Drill-Down (`year -> month -> day -> hour`, keeping `Reference` and `Low-cost` separated).
- **SQL:** `sql/08_olap_operations.sql` §8.2.
- **Observed Results:**
  - **Level 1 (`year`, `9` rows):**
    - `Reference`: `2021` `128.1`, `2022` `149.7`, `2023` `123.4`, `2024` `148.1`, `2025` `207.7` (Jan–Mar only).
    - `Low-cost`: `2023` `211.6` (Nov–Dec only), `2024` `97.8`, `2025` `104.0`, `2026` `88.7`.
  - **Level 2 (`2024` months, `23` rows):** Peak in November (`Reference`: **`329.0`**, `Low-cost`: **`211.5`**) and December (`Reference`: **`231.8`**, `Low-cost`: **`170.8`**); June is `NULL` for Reference (incomplete/missing days).
  - **Level 3 (`2024-12` days, `62` rows):** Daily PM2.5 ranged from `90.7` (`2024-12-04`, AQI `176`) up to `293.6` (`2024-12-27` Low-cost, AQI `437`).
  - **Level 4 (`2024-12-10` hours, `48` rows):** `US Diplomatic Post: Lahore` (Reference) peaked at `09:00` (**`266.0 µg/m³`**, AQI `382`, *Hazardous*); `Low-cost` (`Lahore`) ranged from `53.0` (`18:00`) to `182.1` (`23:00`).
- **Plain-English Reading:** Separating `Reference` and `Low-cost` reveals that Low-cost sensors systematically read lower than the Reference monitor during severe smog (`211.5` vs `329.0` in Nov 2024), and Reference `2025` (`207.7`) reflects only winter months before the `2025-03-04` feed cutoff.

---

## 8.3 SLICE (Lahore `year × month` Matrix & Winter City Ranking)

- **OLAP Operation:** Slice (fixing `city_name = 'Lahore'`; fixing `season = 'Winter'`).
- **SQL:** `sql/08_olap_operations.sql` §8.3.
- **Observed Results:**
  - **Lahore `year × month` (`9` rows):** Reference `2021-12` hit **`361.5 µg/m³`** and `2024-11` hit **`329.0 µg/m³`**; `NULL` cells appear where Reference monitors had `< 18h` complete days (e.g., `2022` Mar/Jul–Sep/Nov–Dec) or after the `2025-03-04` cutoff.
  - **Winter Ranking (`Reference`, `4` rows):** Lahore (**`229.6`**) > Peshawar (**`145.0`**) > Islamabad (**`101.5`**) > Karachi (**`83.6 µg/m³`**).
- **Plain-English Reading:** Even the cleanest Reference city in Winter (Karachi, `83.6`) exceeds the WHO 24h guideline (`15 µg/m³`) by 5.6x, while Lahore averages 15.3x the WHO guideline.

---

## 8.4 DICE (Sub-Cube: `Lahore/Islamabad/Rawalpindi` × `2023–2025` × `is_smog_season = 1` × `Reference`)

- **OLAP Operation:** Dice (4 simultaneous dimension filters).
- **SQL:** `sql/08_olap_operations.sql` §8.4.
- **Observed Results (`21` rows):**
  - Only `Islamabad` and `Lahore` appear (`Rawalpindi` has `0` Reference monitors).
  - In `Lahore` during `2023`–`2025` smog-season months, **nearly 100% of complete days exceeded both WHO (`15`) and NEQS (`35`)** (e.g., Nov 2024: `30/30` days over both; Dec 2024: `31/31` days over both).
- **Plain-English Reading:** During Oct–Jan smog season in Lahore, a compliant day under either WHO or Pakistan NEQS is virtually nonexistent.

---

## 8.5 PIVOT (`cities × seasons` & `cities × day_part`, Reference Only)

- **OLAP Operation:** Pivot (`CASE WHEN` rotation of `season` and `day_part`).
- **SQL:** `sql/08_olap_operations.sql` §8.5.
- **Observed Results (`4` rows each):**
  - **Cities × Seasons:** Lahore (`229.6` Winter / `60.4` Summer), Peshawar (`145.0` / `51.1`), Islamabad (`101.5` / `31.6`), Karachi (`83.6` / `26.0`).
  - **Cities × Day Part:** Lahore peaks during `Late night` (`145.3`) and `Morning rush` (`145.2`) vs `Daytime` (`92.3`); Islamabad and Peshawar peak in `Evening` (`68.3` and `88.5`).

---

## 8.6 DRILL-ACROSS (Air Quality × Weather; Air Quality × Fire Lags)

- **OLAP Operation:** Drill-Across (`fact_air_quality_daily` joined via conformed `city_key` + `date_key` to `fact_weather_hourly`, and via `date_key` to `fact_fire_daily` in `vw_fire_lag`).
- **SQL:** `sql/08_olap_operations.sql` §8.6.
- **Observed Results:**
  - **Air × Weather (`9` rows):**
    - Temperature correlation is **negative in every city** (`-0.387` Quetta to `-0.725` Faisalabad/Rawalpindi).
    - Wind speed correlation is **negative in every city** (`-0.270` Islamabad to `-0.595` Multan).
    - Humidity correlation is **positive in Punjab** (`+0.343` Lahore, `+0.239` Multan) and **strongly negative in Karachi** (`-0.623`, humid sea breeze disperses pollution).
  - **Air × Punjab_PK Fire Lags (Oct–Dec stubble season, `6` core cities):**
    - `Faisalabad`: `lag0 = +0.068` -> `lag3 = +0.180`.
    - `Lahore`: `lag0 = -0.029` -> `lag1 = +0.028` -> `lag2 = +0.066` -> `lag3 = +0.108`.
    - `Islamabad` / `Rawalpindi` / `Peshawar`: negative (`-0.236` to `-0.088`).
    - *Coverage note:* FIRMS data ends `2026-11-02`, and `Faisalabad`/`Rawalpindi` only have `2025–2026` data; correlation does not establish causation.

---

## 8.7 CUBE (`city × season` Emulated via `UNION ALL`)

- **OLAP Operation:** Cube (all 4 combinations of `(city, season)`, `Reference` only).
- **SQL:** `sql/08_olap_operations.sql` §8.7.
- **Observed Results (`25` rows):**
  - Seasonal `ALL`-city averages: Winter **`140.6`** > Autumn **`99.7`** > Spring **`52.4`** > Summer **`41.2`**, overall **`81.9 µg/m³`**.

---

## 8.8 WINDOW & RANKING OPERATIONS

- **OLAP Operation:** `RANK()`, `LAG()`, `AVG() OVER (... ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)`, and gaps-and-islands (`vw_longest_episode`).
- **SQL:** `sql/08_olap_operations.sql` §8.8.
- **Observed Results:**
  - **Annual City Rank by Unhealthy+ Days (`34` rows):** Lahore ranked **#1** in `2021` (`175` days), `2023` (`181`), `2024` (`246`), `2025` (`220`), and `2026` (`192`); Peshawar was #1 in `2022` (`137` days, when Lahore Reference had `100` valid days).
  - **Year-over-Year Change (`34` rows):** `2026` (through Nov 30, Low-cost only in most cities) shows lower PM2.5 than `2025` across all 9 cities (e.g., Lahore `-22.6`, Faisalabad `-43.8`, Gujranwala `-33.7`, though 2025 in the 5 new cities covered only Jun–Dec).
  - **7-Day Moving Average (`1,668` rows for Lahore):** Smooths daily spikes from `2021-01-01` (`285.8`) through `2026-11-30` (`209.4`).
  - **Longest Smog Episode (`9` rows):** **Lahore** recorded **`136` consecutive Unhealthy+ days** (`2024-10-07` to `2025-02-19`, avg **`230.3 µg/m³`**), followed by Multan (`73` days, `2025-11-15`–`2026-01-26`), and Faisalabad/Gujranwala/Peshawar/Rawalpindi (`69` days each in winter `2025–2026`).

---

## 8.9 SELECTED BI EVIDENCE QUERIES

| Question | Key Observed Findings |
| :--- | :--- |
| **B4** (Smog season vs rest of year) | Smog season (Oct–Jan) is **1.77x** (Quetta: `48.8` vs `27.6`) to **3.63x** (Multan: `180.8` vs `49.9`) higher than Feb–Sep; Lahore is `207.2` vs `71.1` (**2.91x**). |
| **B5** (Weekend vs weekday) | Minimal difference across all 9 cities (e.g., Lahore `115.5` weekend vs `118.4` weekday; Karachi `46.9` vs `46.6`). |
| **C3** (Rain vs consecutive prior day) | Rain (`>= 1 mm`) reduces PM2.5 in **all 9 cities**: Lahore **`-10.5`**, Faisalabad **`-7.9`**, Gujranwala **`-7.7`**, Peshawar **`-7.2 µg/m³`**; dry days drift `+0.1` to `+3.4`. |
| **C4** (Foggy / inversion vs normal) | Inversion days (`>= 3h`) average **`256.1`** in Lahore (vs `89.7` normal) and **`244.1`** in Faisalabad (vs `99.0` normal). Karachi has `NULL` inversion days (0 days with `>= 3h` meeting the proxy). |
| **F1** (Days over NEQS / WHO) | In `2024`–`2025`, Lahore exceeded WHO (`15`) on **`356/356`** and **`357/357`** valid days, and NEQS (`35`) on **`324`** and **`328`** days. |
| **F2** (Winter vs WHO `15 µg/m³`) | Winter PM2.5 reaches **14.3x** WHO in Faisalabad (`214.1`), **14.0x** in Lahore (`210.0`), **12.5x** in Gujranwala (`187.8`), and **3.2x** in Quetta (`48.2`). |
| **F3** (% safe hours, Reference) | Lahore Reference safe hours (`Good`/`Moderate`) dropped to **`0.6%`** in `2025` (Jan–Mar only) and **`9.9%`** in `2024`; Karachi Reference ranged `47.0%`–`62.8%` (`2021`–`2024`). |
| **F4** (School advisory `AQI >= 201`) | **`1,532`** city-days across the 9 cities reached *Very Unhealthy* or *Hazardous*. |
| **F5** (Most frequent AQI category) | *Unhealthy* is the modal category in Lahore (`555` days), Peshawar (`633`), Faisalabad (`170`), and Gujranwala (`164`); *Moderate* is modal in Karachi (`824`), Islamabad (`598`), Quetta (`344`), and Rawalpindi (`203`). |
| **A3** (Station ranking, `142` rows) | Separates `Reference` vs `Low-cost` per station in Lahore, Islamabad, and Rawalpindi. *(Note: `dim_station` assigns stations to nearest city within 40 km, so a few border stations such as `DC Office Sialkot` or `Dewan Cement Hattar` fall under `Islamabad` if closer to its coordinates.)* |
| **A5** (Province trend, `26` rows) | Punjab consistently records the highest annual PM2.5 (`80.7`–`149.7`), followed by KP (`71.6`–`106.0`), ICT (`45.3`–`66.2`), Sindh (`40.2`–`54.7`), and Balochistan (`33.1`–`38.0`, `2025`–`2026` only). |

---

## Index Usage Verification (`EXPLAIN`)

Verified via `EXPLAIN SELECT * FROM <view>`:
1. **`vw_city_hourly_profile`:** Uses `pollutant_code` (`const` on `dim_pollutant`), `ix_faq_pol_date` (`ref` on `fact_air_quality`, ~881k rows), and `PRIMARY` (`eq_ref`) on `dim_time`, `dim_station`, `dim_city`, and `dim_date`.
2. **`vw_weather_air_daily`:** Uses `pollutant_code` (`const`), `fk_fad_pol` (`ref` on `fact_air_quality_daily`), `PRIMARY` (`eq_ref`) on `dim_date`/`dim_aqi_category`, `PRIMARY` index scan on `fact_weather_hourly`, and `<auto_key0>` hash/ref join on `(city_key, date_key)`.
3. **`vw_fire_lag`:** Uses `full_date` range index scan (`Using index` on `dim_date`), `region_name` (`const` on `dim_fire_region`), `PRIMARY` (`eq_ref` on `fact_fire_daily`), and `fk_fad_pol` (`ref` on `fact_air_quality_daily`).
