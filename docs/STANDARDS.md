# Air Quality Standards & AQI Breakpoints Verification

All regulatory limits and index breakpoints in `air_dw.dim_pollutant` and `air_dw.ref_aqi_breakpoint` were audited against official statutory and technical publications.

---

## 1. Pakistan NEQS vs WHO 2021 Guidelines (`dim_pollutant`)

| Pollutant | Code | Unit | NEQS 24h | NEQS Annual | WHO 2021 24h | WHO 2021 Annual | Verification Notes |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| PM2.5 | `pm25` | `µg/m³` | **35** | **15** | **15** | **5** | Verified exact (NEQS effective Jan 2012/2013; WHO 2021 AQG) |
| PM10 | `pm10` | `µg/m³` | **150** | **120** | **45** | **15** | Verified exact |
| NO2 | `no2` | `µg/m³` | **80** | **40** | **25** | **10** | **Updated in `03_dw_schema.sql`:** filled missing NEQS 24h (`80`) and annual (`40`) from S.R.O. 1062(I)/2010 |
| SO2 | `so2` | `µg/m³` | **120** | **80** | **40** | `NULL` | **Updated in `03_dw_schema.sql`:** filled missing NEQS 24h (`120`) and annual (`80`) from S.R.O. 1062(I)/2010; WHO 2021 sets no annual SO2 guideline |
| CO | `co` | `µg/m³` | `NULL` | `NULL` | **4000** | `NULL` | NEQS defines 1h (`10 mg/m³`) and 8h (`5 mg/m³`), no 24h/annual. WHO 2021 24h guideline is `4 mg/m³` (`4000 µg/m³`) |
| O3 | `o3` | `µg/m³` | `NULL` | `NULL` | `NULL` | `NULL` | NEQS defines 1h (`130 µg/m³`); WHO 2021 defines 8h (`100 µg/m³`) and peak-season (`60 µg/m³`), no 24h/annual |

### Official Sources
- **Pakistan NEQS for Ambient Air (`S.R.O. 1062(I)/2010`):**
  - Ministry of Climate Change (MoCC): https://mocc.gov.pk/SiteImage/Misc/files/NEQS%20for%20Ambient%20Air.pdf
  - Pak-EPA Rules PDF: https://environment.gov.pk/SiteImage/Misc/files/Rules/SRO2010NEQSAirWaterNoise.pdf
- **WHO Global Air Quality Guidelines (2021):**
  - World Health Organization (2021): https://www.who.int/publications/b/59593

---

## 2. US EPA Revised AQI Breakpoints (`ref_aqi_breakpoint`)

Per the **U.S. EPA Revised PM2.5 NAAQS & AQI Rule** (effective May 6, 2024; 40 CFR Part 58 Appendix G, Technical Assistance Document **EPA-454/B-24-002**):

### PM2.5 (24-hour average, truncated to 1 decimal place: `trunc_digits = 1`)
| Category | `i_low` | `i_high` | `c_low` (`µg/m³`) | `c_high` (`µg/m³`) | Change vs Draft `03_dw_schema.sql` |
| :--- | ---: | ---: | ---: | ---: | :--- |
| Good | 0 | 50 | 0.0 | 9.0 | Verified exact |
| Moderate | 51 | 100 | 9.1 | 35.4 | Verified exact |
| Unhealthy for Sensitive Groups | 101 | 150 | 35.5 | 55.4 | Verified exact |
| Unhealthy | 151 | 200 | 55.5 | 125.4 | Verified exact |
| Very Unhealthy | 201 | 300 | 125.5 | 225.4 | Verified exact |
| Hazardous | 301 | 500 | 225.5 | **325.4** | **Fixed:** Draft had `500.4` (pre-2024 ceiling); 2024 TAD lowered AQI=500 ceiling to `325.4 µg/m³` |

### PM10 (24-hour average, truncated to integer: `trunc_digits = 0`)
| Category | `i_low` | `i_high` | `c_low` (`µg/m³`) | `c_high` (`µg/m³`) | Verification |
| :--- | ---: | ---: | ---: | ---: | :--- |
| Good | 0 | 50 | 0 | 54 | Verified exact |
| Moderate | 51 | 100 | 55 | 154 | Verified exact |
| Unhealthy for Sensitive Groups | 101 | 150 | 155 | 254 | Verified exact |
| Unhealthy | 151 | 200 | 255 | 354 | Verified exact |
| Very Unhealthy | 201 | 300 | 355 | 424 | Verified exact |
| Hazardous | 301 | 500 | 425 | 604 | Verified exact |

### "Beyond the AQI" Handling (`> 325.4 µg/m³` PM2.5 or `> 604 µg/m³` PM10)
- Per EPA TAD ("Beyond the AQI", EPA-454/B-24-002), concentrations exceeding the AQI=500 breakpoint (`325.4 µg/m³` PM2.5; `604 µg/m³` PM10) scale above 500 using the `301–500` Hazardous equation (`(500 - 301)/(c_high - c_low) * (C - c_low) + 301`) and follow **Hazardous** health guidance (`category_key = 6`).
- In `06_load_facts.sql`, values above `c_high` (`325.4` for PM2.5, `604` for PM10) are computed via that extended Hazardous slope and mapped to `category_key = 6` (`Hazardous`) so severe Lahore smog episodes are never dropped as `NULL`.
- *Note on hourly AQI:* Computing EPA AQI on single-hour `fact_air_quality` rows is an informational proxy; official 24h AQI is evaluated on complete days (`>= 18` valid hours) in `fact_air_quality_daily`.

### Official EPA Sources
- US EPA 2024 PM NAAQS & AQI Fact Sheet: https://www.epa.gov/system/files/documents/2024-02/pm-naaqs-air-quality-index-fact-sheet.pdf
- US EPA Technical Assistance Document (EPA-454/B-24-002): https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P101AP0Q.TXT
- US EPA Beyond the AQI guidance: https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P100W5UG.TXT
