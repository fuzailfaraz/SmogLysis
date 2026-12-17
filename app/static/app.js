/* SmogLysis Observatory Frontend Controller */
const state = {
  mode: "reference",
  meta: null,
  map: null,
  mapLayers: { cities: null, stations: null, fires: null, wind: null },
  playTimer: null,
  charts: {},
  olap: { province: null, city: null, station_key: null, station_name: null },
  simTimer: null,
};

function epaColor(aqi) {
  if (aqi == null) return "#64748b";
  if (aqi <= 50) return "#10b981";
  if (aqi <= 100) return "#eab308";
  if (aqi <= 150) return "#f97316";
  if (aqi <= 200) return "#ef4444";
  if (aqi <= 300) return "#a855f7";
  return "#be123c";
}

async function apiGet(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

async function apiPost(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

function getChart(id) {
  if (!window.echarts) return null;
  const el = document.getElementById(id);
  if (!el) return null;
  if (!state.charts[id]) {
    state.charts[id] = window.echarts.init(el, null, { renderer: "canvas" });
  }
  return state.charts[id];
}

function fmtNum(v, digits = 0) {
  if (v == null || Number.isNaN(v)) return "--";
  return Number(v).toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* -------------------- INIT & GLOBAL MODE -------------------- */
async function init() {
  bindTabs();
  bindModeSwitch();
  bindGeoControls();
  bindSimulator();
  bindOlapControls();

  state.meta = await apiGet("/api/meta");
  populateSelectors();
  initLeafletMap();

  await Promise.all([loadOverview(), loadMap(), loadTrends(), runSimulation(), loadOlap(), loadQuality()]);

  window.addEventListener("resize", () => {
    Object.values(state.charts).forEach((c) => c.resize());
  });
}

function populateSelectors() {
  const { cities, available_years } = state.meta;
  const trendsSel = document.getElementById("trends-city");
  const simSel = document.getElementById("sim-city");
  trendsSel.innerHTML = "";
  simSel.innerHTML = "";

  cities.forEach((c) => {
    const optT = document.createElement("option");
    optT.value = c.city_name;
    optT.textContent = `${c.city_name} (${c.province})${c.has_ground_data ? "" : " — satellite only"}`;
    if (c.city_name === "Lahore") optT.selected = true;
    trendsSel.appendChild(optT);

    if (c.simulator_available) {
      const optS = document.createElement("option");
      optS.value = c.city_name;
      optS.textContent = `${c.city_name} (CV R²=${c.simulator_metrics.cv_r2})`;
      if (c.city_name === "Lahore") optS.selected = true;
      simSel.appendChild(optS);
    }
  });

  const yrSel = document.getElementById("olap-year");
  available_years.forEach((yr) => {
    const opt = document.createElement("option");
    opt.value = yr;
    opt.textContent = String(yr);
    yrSel.appendChild(opt);
  });

  trendsSel.addEventListener("change", loadTrends);
  applyCitySimDefaults("Lahore");
}

function bindTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      const panel = document.getElementById(`tab-${btn.dataset.tab}`);
      panel.classList.add("active");
      setTimeout(() => {
        if (btn.dataset.tab === "geo" && state.map) state.map.invalidateSize();
        Object.values(state.charts).forEach((c) => c.resize());
      }, 60);
    });
  });
}

function bindModeSwitch() {
  document.querySelectorAll("#mode-switch .seg-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      document.querySelectorAll("#mode-switch .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.mode = btn.dataset.mode;
      await Promise.all([loadOverview(), loadMap()]);
    });
  });
}

/* -------------------- OVERVIEW KPIs & RANKING -------------------- */
async function loadOverview() {
  const data = await apiGet(`/api/overview?mode=${state.mode}`);
  const { totals, cities, top_episodes, calibration_details } = data;

  document.getElementById("header-meta").textContent =
    `air_dw live · ${totals.total_cities} cities · ${totals.total_stations} stations (${totals.reference_stations} Reference / ${totals.lowcost_stations} Low-cost) · ${fmtNum(totals.satellite_rows)} satellite rows`;

  document.getElementById("kpi-coverage").textContent = `${totals.total_cities} Cities · ${totals.total_stations} Stn`;
  document.getElementById("kpi-coverage-sub").textContent = `${totals.reference_stations} Reference · ${totals.lowcost_stations} Low-cost`;

  document.getElementById("kpi-volume").textContent = `${(totals.hourly_rows / 1e6).toFixed(2)}M hrs`;
  document.getElementById("kpi-volume-sub").textContent = `+ ${fmtNum(totals.satellite_rows)} satellite months (2005–2024)`;

  if (cities.length) {
    const top = cities[0];
    document.getElementById("kpi-top-city").textContent = `${top.city_name}: ${top.pm25_avg} µg/m³`;
    document.getElementById("kpi-top-city-sub").textContent =
      `${top.who_exceedance_pct}% days > WHO · ${top.neqs_exceedance_pct}% > NEQS (${top.valid_days}d)`;
  }

  if (top_episodes.length) {
    const ep = top_episodes[0];
    document.getElementById("kpi-episode").textContent = `${ep.city_name}: ${ep.days} days`;
    document.getElementById("kpi-episode-sub").textContent = `${ep.start_date} to ${ep.end_date} (avg ${ep.avg_pm25})`;
  }

  const banner = document.getElementById("calibration-banner");
  if (state.mode === "calibrated" && calibration_details) {
    const p = calibration_details.pooled;
    const lhr = calibration_details.per_city.Lahore;
    const isb = calibration_details.per_city.Islamabad;
    document.getElementById("calibration-banner-text").textContent =
      `Reference preferred per city-day; Low-cost readings scaled via OLS (Lahore R²=${lhr.r2}, Islamabad R²=${isb.r2}, Pooled fallback R²=${p.r2} for 5 new cities + Karachi whose overlap R²=0.10 failed the ≥0.50 gate).`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }

  document.getElementById("rank-mode-label").textContent =
    state.mode === "reference" ? "Reference" : state.mode === "lowcost" ? "Low-cost Raw" : "Calibrated Est.";

  const chart = getChart("city-rank-chart");
  if (chart) {
    const sorted = [...cities].reverse();
    chart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 95, right: 24, top: 10, bottom: 26 },
      xAxis: { type: "value", axisLabel: { color: "#94a3b8" }, splitLine: { lineStyle: { color: "rgba(148,163,184,0.12)" } } },
      yAxis: { type: "category", data: sorted.map((c) => c.city_name), axisLabel: { color: "#e2e8f0", fontSize: 11 } },
      series: [{
        type: "bar",
        data: sorted.map((c) => ({
          value: c.pm25_avg,
          itemStyle: { color: c.pm25_avg > 125.4 ? "#ef4444" : c.pm25_avg > 55.4 ? "#f97316" : "#eab308" },
        })),
        label: { show: true, position: "right", color: "#cbd5e1", fontSize: 11, formatter: "{c}" },
      }],
    });
  }
}

/* -------------------- TAB 1: GEO & WIND MAP -------------------- */
function initLeafletMap() {
  if (!window.L) return;
  state.map = window.L.map("leaflet-map", { zoomControl: true }).setView([30.5, 71.2], 6);
  window.L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    attribution: "&copy; OpenStreetMap &copy; CARTO",
    maxZoom: 18,
  }).addTo(state.map);

  state.mapLayers.fires = window.L.layerGroup().addTo(state.map);
  state.mapLayers.stations = window.L.layerGroup().addTo(state.map);
  state.mapLayers.cities = window.L.layerGroup().addTo(state.map);
  state.mapLayers.wind = window.L.layerGroup().addTo(state.map);
}

function bindGeoControls() {
  const dateEl = document.getElementById("map-date");
  const hourEl = document.getElementById("map-hour");
  const zoneEl = document.getElementById("map-zone");
  const playBtn = document.getElementById("btn-play-hours");

  const update = () => {
    document.getElementById("map-hour-label").textContent = `${String(hourEl.value).padStart(2, "0")}:00`;
    loadMap();
  };
  dateEl.addEventListener("change", update);
  hourEl.addEventListener("input", update);
  zoneEl.addEventListener("change", update);

  document.querySelectorAll("[data-preset-date]").forEach((btn) => {
    btn.addEventListener("click", () => {
      dateEl.value = btn.dataset.presetDate;
      hourEl.value = btn.dataset.presetHour;
      update();
    });
  });

  playBtn.addEventListener("click", () => {
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
      playBtn.textContent = "▶ Play 24h";
      return;
    }
    playBtn.textContent = "❚❚ Pause";
    state.playTimer = setInterval(() => {
      const next = (Number(hourEl.value) + 1) % 24;
      hourEl.value = String(next);
      update();
    }, 1100);
  });
}

async function loadMap() {
  const dateVal = document.getElementById("map-date").value;
  const hourVal = Number(document.getElementById("map-hour").value);
  const zoneFilter = document.getElementById("map-zone").value;
  document.getElementById("fire-date-label").textContent = dateVal;

  const data = await apiGet(`/api/map?date=${dateVal}&hour=${hourVal}&mode=${state.mode}`);

  // Fire region summary cards + boxes
  const fireHtml = data.fire_regions.map((fr) => `
    <div class="fire-item">
      <div>
        <strong>${fr.region_name}</strong> (${fr.country})
        <div class="muted">${fr.high_confidence_count} high-conf · avg FRP ${fr.avg_frp} MW</div>
      </div>
      <div class="mono" style="font-size:17px;font-weight:700;color:${fr.hotspot_count > 100 ? "#f97316" : "#94a3b8"}">
        ${fmtNum(fr.hotspot_count)}
      </div>
    </div>
  `).join("");
  document.getElementById("fire-boxes-list").innerHTML = fireHtml;

  if (!state.map || !window.L) return;
  Object.values(state.mapLayers).forEach((lg) => lg.clearLayers());

  // 1. Fire bounding rectangles
  data.fire_regions.forEach((fr) => {
    const intensity = Math.min(0.45, 0.08 + fr.hotspot_count / 1800);
    const col = fr.country === "Pakistan" ? "#fb923c" : "#f43f5e";
    window.L.rectangle([[fr.min_lat, fr.min_lon], [fr.max_lat, fr.max_lon]], {
      color: col, weight: 1.4, fillColor: col, fillOpacity: intensity, dashArray: "4 4",
    }).bindPopup(`<b>${fr.region_name}</b><br/>Hotspots: <b>${fr.hotspot_count}</b><br/>High-conf: ${fr.high_confidence_count}<br/>Avg FRP: ${fr.avg_frp} MW`)
      .addTo(state.mapLayers.fires);
  });

  // 2. Stations (Reference diamonds vs Low-cost circles)
  data.stations.forEach((st) => {
    if (zoneFilter !== "ALL" && st.zone_type !== zoneFilter) return;
    const pm = state.mode === "calibrated" && st.calibrated_pm25 != null ? st.calibrated_pm25 : st.hour_pm25;
    const aqi = state.mode === "calibrated" && st.calibrated_aqi != null ? st.calibrated_aqi : st.aqi;
    const cat = state.mode === "calibrated" && st.calibrated_category ? st.calibrated_category : st.category_name;
    const color = epaColor(aqi);
    const isRef = st.station_type === "Reference";

    if (isRef) {
      const icon = window.L.divIcon({
        className: "",
        html: `<div style="width:13px;height:13px;transform:rotate(45deg);background:${color};border:2px solid #fff;box-shadow:0 0 8px rgba(0,0,0,0.7);"></div>`,
        iconSize: [14, 14], iconAnchor: [7, 7],
      });
      window.L.marker([st.latitude, st.longitude], { icon })
        .bindPopup(`<b>${st.station_name}</b> (${st.city_name})<br/>Type: <b>Reference</b> · Zone: ${st.zone_type}<br/>PM2.5: <b>${pm ?? "No reading"}</b> µg/m³ · AQI: ${aqi ?? "--"} (${cat ?? "--"})`)
        .addTo(state.mapLayers.stations);
    } else {
      window.L.circleMarker([st.latitude, st.longitude], {
        radius: pm != null ? 6 : 3.5,
        color: "#0b0f14",
        weight: 1,
        fillColor: pm != null ? color : "#475569",
        fillOpacity: pm != null ? 0.88 : 0.35,
      }).bindPopup(`<b>${st.station_name}</b> (${st.city_name})<br/>Type: Low-cost · Zone: ${st.zone_type}<br/>${state.mode === "calibrated" && st.calibrated_pm25 != null ? `Calibrated Est.: <b>${st.calibrated_pm25}</b> (Raw: ${st.hour_pm25})` : `PM2.5: <b>${pm ?? "No reading"}</b>`} µg/m³ · AQI: ${aqi ?? "--"}`)
        .addTo(state.mapLayers.stations);
    }
  });

  // 3. Cities + Wind vectors
  data.cities.forEach((c) => {
    const color = epaColor(c.display_aqi);
    window.L.circleMarker([c.latitude, c.longitude], {
      radius: 13,
      color: "#e2e8f0",
      weight: 1.5,
      fillColor: color,
      fillOpacity: c.display_pm25 != null ? 0.32 : 0.12,
    }).bindPopup(`<b>${c.city_name}</b> (${c.province})<br/>Daily PM2.5: <b>${c.display_pm25 ?? "N/A"}</b> µg/m³ · AQI: ${c.display_aqi ?? "--"} (${c.category_name ?? "--"})<br/>Temp: ${c.temperature ?? "--"}°C · RH: ${c.humidity ?? "--"}% · Wind: ${c.wind_speed ?? "--"} km/h @ ${c.wind_direction ?? "--"}°<br/>Foggy: ${c.is_foggy ? "Yes" : "No"} · Inversion proxy: ${c.is_inversion_proxy ? "Yes" : "No"}`)
      .addTo(state.mapLayers.cities);

    if (c.wind_direction != null && c.wind_speed != null) {
      // Wind blows FROM wind_direction -> arrow points TO (wind_direction + 180)
      const deg = (Number(c.wind_direction) + 180) % 360;
      const wIcon = window.L.divIcon({
        className: "wind-icon",
        html: `<div style="transform:rotate(${deg}deg);color:#38bdf8;font-size:15px;font-weight:700;text-shadow:0 1px 4px #000;">&#8593;</div>`,
        iconSize: [20, 20], iconAnchor: [10, 10],
      });
      window.L.marker([c.latitude, c.longitude], { icon: wIcon, interactive: false }).addTo(state.mapLayers.wind);
    }
  });
}

/* -------------------- TAB 2: 20-YR TIME MACHINE -------------------- */
async function loadTrends() {
  const city = document.getElementById("trends-city").value || "Lahore";
  const data = await apiGet(`/api/trends?city=${encodeURIComponent(city)}`);

  // Mann-Kendall badges & table
  const tbody = document.querySelector("#mk-table tbody");
  const badges = document.getElementById("mk-summary-badges");
  const rows = [];
  const chipHtml = [];

  (data.mann_kendall.satellite || []).forEach((s) => {
    rows.push(`<tr><td>Satellite PM2.5 (2005–2024)</td><td>${s.years}</td><td>20 yrs</td><td class="mono">${s.pm25_annual_slope_ugm3_per_yr} /yr</td><td class="mono">${s.pm25_p_value}</td><td>${s.pm25_trend}</td></tr>`);
    rows.push(`<tr><td>Satellite AOD (2005–2024)</td><td>${s.years}</td><td>20 yrs</td><td class="mono">${s.aod_annual_slope_per_yr} /yr</td><td class="mono">${s.aod_p_value}</td><td>${s.aod_p_value <= 0.05 ? "significant" : "no trend"}</td></tr>`);
    rows.push(`<tr><td>Satellite NO2 col (molecules/cm²)</td><td>${s.years}</td><td>20 yrs</td><td class="mono">${s.no2_1e15_slope_per_yr}e15 /yr</td><td class="mono">${s.no2_p_value}</td><td>${s.no2_p_value <= 0.05 ? "significant" : "no trend"}</td></tr>`);
    chipHtml.push(`<span class="mk-chip">Satellite PM2.5 Slope: <b class="mono">${s.pm25_annual_slope_ugm3_per_yr} µg/m³/yr</b> (p=${s.pm25_p_value}, ${s.pm25_trend})</span>`);
  });

  (data.mann_kendall.ground || []).forEach((g) => {
    rows.push(`<tr><td>Ground (${g.station_type})</td><td>${g.span}</td><td>${g.n_months} mos</td><td class="mono">${g.monthly_slope_ugm3_per_mo ?? "--"} /mo</td><td class="mono">${g.p_value ?? "--"}</td><td>${g.trend}</td></tr>`);
    chipHtml.push(`<span class="mk-chip">Ground ${g.station_type}: <b class="mono">${g.monthly_slope_ugm3_per_mo ?? "--"}/mo</b> (${g.n_months} mos)</span>`);
  });
  tbody.innerHTML = rows.join("") || "<tr><td colspan='6'>No trend records</td></tr>";
  badges.innerHTML = chipHtml.join("");

  // Dual-Era timeline
  const axisMap = new Map();
  const ymKey = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
  data.satellite_monthly.forEach((r) => {
    const k = ymKey(r.year, r.month);
    if (!axisMap.has(k)) axisMap.set(k, {});
    axisMap.get(k).sat = r.pm25;
  });
  data.ground_monthly.forEach((r) => {
    const k = ymKey(r.year, r.month);
    if (!axisMap.has(k)) axisMap.set(k, {});
    if (r.station_type === "Reference") axisMap.get(k).ref = r.pm25;
    else axisMap.get(k).lc = r.pm25;
  });
  const keys = [...axisMap.keys()].sort();

  const dualChart = getChart("dual-era-chart");
  if (dualChart) {
    dualChart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: { data: ["Satellite Modelled PM2.5 (2005–2024)", "Reference Ground PM2.5", "Low-cost Ground PM2.5"], textStyle: { color: "#cbd5e1" } },
      dataZoom: [{ type: "inside", start: keys.length > 60 ? 60 : 0 }, { type: "slider", start: keys.length > 60 ? 60 : 0 }],
      grid: { left: 48, right: 20, top: 38, bottom: 52 },
      xAxis: { type: "category", data: keys, axisLabel: { color: "#94a3b8" } },
      yAxis: { type: "value", name: "PM2.5 (µg/m³)", nameTextStyle: { color: "#94a3b8" }, axisLabel: { color: "#94a3b8" }, splitLine: { lineStyle: { color: "rgba(148,163,184,0.12)" } } },
      series: [
        { name: "Satellite Modelled PM2.5 (2005–2024)", type: "line", smooth: 0.2, showSymbol: false, lineStyle: { width: 1.5, type: "dashed", color: "#38bdf8" }, data: keys.map((k) => axisMap.get(k).sat ?? null) },
        { name: "Reference Ground PM2.5", type: "line", smooth: 0.2, showSymbol: false, lineStyle: { width: 2.5, color: "#ef4444" }, data: keys.map((k) => axisMap.get(k).ref ?? null) },
        { name: "Low-cost Ground PM2.5", type: "line", smooth: 0.2, showSymbol: false, lineStyle: { width: 2, color: "#eab308" }, data: keys.map((k) => axisMap.get(k).lc ?? null) },
      ],
    }, true);
  }

  // Lahore 136-day episode replay
  const ep = data.lahore_136d_episode || [];
  const epChart = getChart("episode-replay-chart");
  if (epChart) {
    epChart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: { data: ["Lahore PM2.5 (µg/m³)", "Punjab PK Fires", "Punjab/Haryana IN Fires", "Inversion Hours"], textStyle: { color: "#cbd5e1" } },
      grid: { left: 48, right: 54, top: 36, bottom: 32 },
      xAxis: { type: "category", data: ep.map((r) => r.full_date), axisLabel: { color: "#94a3b8" } },
      yAxis: [
        { type: "value", name: "PM2.5 (µg/m³)", axisLabel: { color: "#94a3b8" }, splitLine: { lineStyle: { color: "rgba(148,163,184,0.12)" } } },
        { type: "value", name: "Fires / Inv Hrs", axisLabel: { color: "#94a3b8" }, splitLine: { show: false } },
      ],
      series: [
        { name: "Lahore PM2.5 (µg/m³)", type: "line", yAxisIndex: 0, lineStyle: { width: 2.5, color: "#ef4444" }, data: ep.map((r) => r.pm25_avg) },
        { name: "Punjab PK Fires", type: "bar", yAxisIndex: 1, stack: "fires", itemStyle: { color: "rgba(251,146,60,0.55)" }, data: ep.map((r) => r.punjab_pk_fires) },
        { name: "Punjab/Haryana IN Fires", type: "bar", yAxisIndex: 1, stack: "fires", itemStyle: { color: "rgba(244,63,94,0.45)" }, data: ep.map((r) => r.punjab_in_fires) },
        { name: "Inversion Hours", type: "line", yAxisIndex: 1, showSymbol: false, lineStyle: { width: 1.5, color: "#38bdf8" }, data: ep.map((r) => r.inversion_hours) },
      ],
    }, true);
  }
}

/* -------------------- TAB 3: WHAT-IF SIMULATOR -------------------- */
function applyCitySimDefaults(city) {
  const rec = state.meta.cities.find((c) => c.city_name === city);
  if (!rec || !rec.simulator_defaults) return;
  const d = rec.simulator_defaults;
  document.getElementById("sim-temp").value = d.avg_temp;
  document.getElementById("sim-hum").value = Math.round(d.avg_humidity);
  document.getElementById("sim-wind").value = d.avg_wind;
  document.getElementById("sim-rain").value = d.rain_mm;
  document.getElementById("sim-fog").value = Math.round(d.foggy_hours);
  document.getElementById("sim-inv").value = Math.round(d.inversion_hours);
  document.getElementById("sim-ref").checked = rec.has_reference;
  syncSimLabels();
}

function syncSimLabels() {
  document.getElementById("val-temp").textContent = Number(document.getElementById("sim-temp").value).toFixed(1);
  document.getElementById("val-hum").textContent = document.getElementById("sim-hum").value;
  document.getElementById("val-wind").textContent = Number(document.getElementById("sim-wind").value).toFixed(1);
  document.getElementById("val-rain").textContent = Number(document.getElementById("sim-rain").value).toFixed(1);
  document.getElementById("val-fog").textContent = document.getElementById("sim-fog").value;
  document.getElementById("val-inv").textContent = document.getElementById("sim-inv").value;
  document.getElementById("val-fire").textContent = document.getElementById("sim-fire").value;
}

function bindSimulator() {
  const form = document.getElementById("sim-form");
  document.getElementById("sim-city").addEventListener("change", (e) => {
    applyCitySimDefaults(e.target.value);
    runSimulation();
  });

  form.addEventListener("input", () => {
    syncSimLabels();
    clearTimeout(state.simTimer);
    state.simTimer = setTimeout(runSimulation, 140);
  });

  document.querySelectorAll(".sim-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.preset;
      if (p === "smog") {
        document.getElementById("sim-month").value = "11";
        document.getElementById("sim-temp").value = "14.5";
        document.getElementById("sim-hum").value = "80";
        document.getElementById("sim-wind").value = "3.5";
        document.getElementById("sim-rain").value = "0";
        document.getElementById("sim-fog").value = "8";
        document.getElementById("sim-inv").value = "10";
        document.getElementById("sim-fire").value = "0";
        document.getElementById("sim-emergency").checked = false;
      } else if (p === "rain") {
        document.getElementById("sim-temp").value = "17.0";
        document.getElementById("sim-hum").value = "88";
        document.getElementById("sim-wind").value = "14.0";
        document.getElementById("sim-rain").value = "12.0";
        document.getElementById("sim-fog").value = "0";
        document.getElementById("sim-inv").value = "0";
      } else {
        document.getElementById("sim-month").value = "11";
        document.getElementById("sim-fire").value = "50";
        document.getElementById("sim-emergency").checked = true;
      }
      syncSimLabels();
      runSimulation();
    });
  });
}

async function runSimulation() {
  const payload = {
    city_name: document.getElementById("sim-city").value || "Lahore",
    avg_temp: Number(document.getElementById("sim-temp").value),
    avg_humidity: Number(document.getElementById("sim-hum").value),
    avg_wind: Number(document.getElementById("sim-wind").value),
    rain_mm: Number(document.getElementById("sim-rain").value),
    foggy_hours: Number(document.getElementById("sim-fog").value),
    inversion_hours: Number(document.getElementById("sim-inv").value),
    fire_reduction_pct: Number(document.getElementById("sim-fire").value),
    month: Number(document.getElementById("sim-month").value),
    is_smog_emergency: document.getElementById("sim-emergency").checked ? 1 : 0,
    is_weekend: document.getElementById("sim-weekend").checked ? 1 : 0,
    is_ramadan: document.getElementById("sim-ramadan").checked ? 1 : 0,
    is_eid: document.getElementById("sim-eid").checked ? 1 : 0,
    is_reference: document.getElementById("sim-ref").checked ? 1 : 0,
  };

  const out = await apiPost("/api/simulate", payload);
  document.getElementById("sim-pm25").textContent = `${out.predicted_pm25} µg/m³`;
  document.getElementById("sim-band").textContent = `${out.band_low}–${out.band_high} µg/m³`;
  document.getElementById("sim-safe").textContent = `${out.estimated_safe_hours_pct}%`;
  document.getElementById("sim-cv").textContent = `R² ${out.cv_metrics.cv_r2} (MAE ${out.cv_metrics.cv_mae_ugm3})`;
  document.getElementById("sim-advisory").innerHTML =
    `<b>${out.category_name} (AQI ${out.aqi})</b>: ${out.health_message}`;

  const noteEl = document.getElementById("sim-consistency-note");
  if (out.consistency_note) {
    noteEl.textContent = out.consistency_note;
    noteEl.classList.remove("hidden");
  } else {
    noteEl.classList.add("hidden");
  }

  const gauge = getChart("sim-gauge");
  if (gauge) {
    gauge.setOption({
      backgroundColor: "transparent",
      series: [{
        type: "gauge",
        min: 0,
        max: 500,
        splitNumber: 5,
        axisLine: {
          lineStyle: {
            width: 16,
            color: [[0.10, "#10b981"], [0.20, "#eab308"], [0.30, "#f97316"], [0.40, "#ef4444"], [0.60, "#a855f7"], [1, "#be123c"]],
          },
        },
        pointer: { itemStyle: { color: "#e2e8f0" } },
        axisTick: { show: false },
        splitLine: { length: 12, lineStyle: { color: "#0b0f14", width: 2 } },
        axisLabel: { color: "#94a3b8", fontSize: 11 },
        detail: { valueAnimation: true, formatter: "AQI {value}", color: "#e2e8f0", fontSize: 22, offsetCenter: [0, "65%"] },
        data: [{ value: Math.min(500, out.aqi), name: out.category_name }],
        title: { color: "#94a3b8", fontSize: 12, offsetCenter: [0, "86%"] },
      }],
    });
  }
}

/* -------------------- TAB 4: OLAP EXPLORER -------------------- */
function bindOlapControls() {
  document.getElementById("olap-year").addEventListener("change", loadOlap);
  document.getElementById("olap-stype").addEventListener("change", loadOlap);
  document.getElementById("btn-olap-reset").addEventListener("click", () => {
    state.olap = { province: null, city: null, station_key: null, station_name: null };
    loadOlap();
  });
}

function renderBreadcrumb() {
  const bc = document.getElementById("olap-breadcrumb");
  const parts = [`<button class="crumb-btn" data-lvl="root">Pakistan</button>`];
  if (state.olap.province) {
    parts.push(`<span>/</span><button class="crumb-btn" data-lvl="province">${state.olap.province}</button>`);
  }
  if (state.olap.city) {
    parts.push(`<span>/</span><button class="crumb-btn" data-lvl="city">${state.olap.city}</button>`);
  }
  if (state.olap.station_name) {
    parts.push(`<span>/</span><span class="mono">${state.olap.station_name}</span>`);
  }
  bc.innerHTML = parts.join("");
  bc.querySelectorAll(".crumb-btn").forEach((b) => {
    b.addEventListener("click", () => {
      if (b.dataset.lvl === "root") state.olap = { province: null, city: null, station_key: null, station_name: null };
      if (b.dataset.lvl === "province") state.olap = { province: state.olap.province, city: null, station_key: null, station_name: null };
      if (b.dataset.lvl === "city") state.olap = { ...state.olap, station_key: null, station_name: null };
      loadOlap();
    });
  });
}

async function loadOlap() {
  renderBreadcrumb();
  const params = new URLSearchParams();
  const yr = document.getElementById("olap-year").value;
  const st = document.getElementById("olap-stype").value;
  if (yr) params.set("year", yr);
  params.set("station_type", st);
  if (state.olap.station_key != null) params.set("station_key", String(state.olap.station_key));
  else if (state.olap.city) params.set("city", state.olap.city);
  else if (state.olap.province) params.set("province", state.olap.province);

  const data = await apiGet(`/api/olap?${params.toString()}`);
  const thead = document.getElementById("olap-thead");
  const tbody = document.getElementById("olap-tbody");
  const titleMap = {
    province: "Level 1: Province Roll-Up (Click row to drill to Cities)",
    city: `Level 2: Cities in ${state.olap.province} (Click row to drill to Stations)`,
    station: `Level 3: Stations in ${state.olap.city} (Reference & Low-cost separate)`,
    hour: `Level 4: Diurnal Hourly Profile — ${state.olap.station_name}`,
  };
  document.getElementById("olap-title").textContent = titleMap[data.level];

  if (data.level === "province") {
    thead.innerHTML = "<tr><th>Province</th><th>Tier</th><th>PM2.5 Avg</th><th>Valid Days</th></tr>";
    tbody.innerHTML = data.rows.map((r) => `
      <tr class="clickable" data-province="${r.province}">
        <td><b>${r.province}</b></td><td>${r.station_type}</td><td class="mono">${r.pm25_avg}</td><td class="mono">${fmtNum(r.valid_days)}</td>
      </tr>`).join("");
    tbody.querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", () => {
      state.olap.province = tr.dataset.province;
      loadOlap();
    }));
  } else if (data.level === "city") {
    thead.innerHTML = "<tr><th>City</th><th>Tier</th><th>PM2.5 Avg</th><th>Valid Days</th></tr>";
    tbody.innerHTML = data.rows.map((r) => `
      <tr class="clickable" data-city="${r.city_name}">
        <td><b>${r.city_name}</b></td><td>${r.station_type}</td><td class="mono">${r.pm25_avg}</td><td class="mono">${fmtNum(r.valid_days)}</td>
      </tr>`).join("");
    tbody.querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", () => {
      state.olap.city = tr.dataset.city;
      loadOlap();
    }));
  } else if (data.level === "station") {
    thead.innerHTML = "<tr><th>Station</th><th>Type</th><th>Zone</th><th>PM2.5 Avg</th><th>Hours</th></tr>";
    tbody.innerHTML = data.rows.map((r) => `
      <tr class="clickable" data-skey="${r.station_key}" data-sname="${esc(r.station_name)}">
        <td><b>${esc(r.station_name)}</b></td><td>${esc(r.station_type)}</td><td>${esc(r.zone_type)}</td><td class="mono">${r.pm25_avg}</td><td class="mono">${fmtNum(r.readings)}</td>
      </tr>`).join("");
    tbody.querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", () => {
      state.olap.station_key = Number(tr.dataset.skey);
      state.olap.station_name = tr.dataset.sname;
      loadOlap();
    }));
  } else {
    thead.innerHTML = "<tr><th>Hour (PKT)</th><th>Day Part</th><th>PM2.5 Avg</th><th>Readings</th></tr>";
    tbody.innerHTML = data.rows.map((r) => `
      <tr><td class="mono">${r.hour_label}</td><td>${r.day_part}</td><td class="mono">${r.pm25_avg}</td><td class="mono">${fmtNum(r.readings)}</td></tr>`).join("");
  }

  const olapChart = getChart("olap-chart");
  if (olapChart) {
    const labels = data.rows.slice(0, 24).map((r) => r.province || r.city_name || r.station_name || r.hour_label);
    const vals = data.rows.slice(0, 24).map((r) => r.pm25_avg);
    olapChart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      grid: { left: 48, right: 16, top: 18, bottom: 48 },
      xAxis: { type: "category", data: labels, axisLabel: { color: "#94a3b8", rotate: labels.length > 8 ? 22 : 0 } },
      yAxis: { type: "value", axisLabel: { color: "#94a3b8" }, splitLine: { lineStyle: { color: "rgba(148,163,184,0.12)" } } },
      series: [{ type: data.level === "hour" ? "line" : "bar", smooth: 0.25, data: vals, itemStyle: { color: "#38bdf8" } }],
    }, true);
  }

  const evChart = getChart("event-effect-chart");
  if (evChart) {
    const topEv = (data.event_effects || []).slice(0, 14).reverse();
    evChart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 155, right: 32, top: 16, bottom: 28 },
      xAxis: { type: "value", name: "% vs Baseline", axisLabel: { color: "#94a3b8" }, splitLine: { lineStyle: { color: "rgba(148,163,184,0.12)" } } },
      yAxis: { type: "category", data: topEv.map((e) => `${e.city_name} · ${e.event_type} (${e.season})`), axisLabel: { color: "#cbd5e1", fontSize: 11 } },
      series: [{
        type: "bar",
        data: topEv.map((e) => ({ value: e.pct_change, itemStyle: { color: e.pct_change >= 0 ? "#ef4444" : "#10b981" } })),
        label: { show: true, position: "right", color: "#cbd5e1", formatter: "{c}%" },
      }],
    }, true);
  }
}

/* -------------------- TAB 5: DATA QUALITY X-RAY -------------------- */
async function loadQuality() {
  const data = await apiGet("/api/quality");

  document.querySelector("#dq-table tbody").innerHTML = data.dq_rejects.map((r) => `
    <tr><td class="mono">${r.reason}</td><td class="mono">${fmtNum(r.rejected_rows)}</td><td class="mono">${r.min_val}</td><td class="mono">${r.max_val}</td></tr>
  `).join("");

  const dqChart = getChart("dq-rejects-chart");
  if (dqChart) {
    dqChart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "item" },
      series: [{
        type: "pie", radius: ["46%", "74%"],
        label: { color: "#e2e8f0", formatter: "{b}: {c}" },
        data: data.dq_rejects.map((r) => ({ name: r.reason, value: r.rejected_rows })),
      }],
    });
  }

  const zoneChart = getChart("zone-chart");
  if (zoneChart) {
    zoneChart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      grid: { left: 120, right: 24, top: 10, bottom: 26 },
      xAxis: { type: "value", axisLabel: { color: "#94a3b8" }, splitLine: { lineStyle: { color: "rgba(148,163,184,0.12)" } } },
      yAxis: { type: "category", data: data.zone_breakdown.map((z) => z.zone_type), axisLabel: { color: "#e2e8f0" } },
      series: [{ type: "bar", data: data.zone_breakdown.map((z) => z.stations), itemStyle: { color: "#38bdf8" }, label: { show: true, position: "right", color: "#cbd5e1" } }],
    });
  }

  document.querySelector("#station-quality-table tbody").innerHTML = data.station_quality_top100.map((s) => `
    <tr>
      <td>${s.station_name}</td><td>${s.city_name}</td><td>${s.station_type}</td><td>${s.zone_type}</td>
      <td class="mono">${s.pollutant_code}</td><td class="mono">${s.first_day}..${s.last_day}</td>
      <td class="mono">${fmtNum(s.hours_present)}</td><td class="mono">${s.completeness_pct}%</td><td class="mono">${s.interpolated_pct}%</td>
    </tr>
  `).join("");

  document.querySelector("#etl-log-table tbody").innerHTML = data.etl_log.map((l) => `
    <tr>
      <td class="mono">${l.run_id}</td><td class="mono">${l.run_ts}</td><td>${l.step}</td><td>${l.source}</td>
      <td class="mono">${fmtNum(l.rows_read)}</td><td class="mono">${fmtNum(l.rows_loaded)}</td><td class="mono">${fmtNum(l.rows_rejected)}</td><td>${l.note ?? ""}</td>
    </tr>
  `).join("");
}

window.addEventListener("DOMContentLoaded", () => {
  init().catch((err) => {
    document.getElementById("header-meta").textContent = `Error: ${err.message}`;
    console.error(err);
  });
});
