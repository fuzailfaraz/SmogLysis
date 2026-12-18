"use strict";
const $ = (id) => document.getElementById(id),
  all = (sel) => [...document.querySelectorAll(sel)];
const paths = {
  pulse: "M2 12H7L10 3L15 21L18 12H22",
  rain: "M5 14A4 4 0 0 1 6 6A6 6 0 0 1 18 7A4 4 0 0 1 19 14M8 16L7 20M13 16L12 20M18 16L17 20",
  thermo: "M9 14V5a3 3 0 0 1 6 0V14A5 5 0 1 1 9 14ZM12 9V17",
  drop: "M12 2Q5 11 5 15A7 7 0 0 0 19 15Q19 11 12 2ZM9 15Q9 17 11 18",
  fog: "M2 5H18M7 10H22M3 15H15M9 20H21",
  protect: "M12 2L21 6V12Q20 18 12 22Q4 18 3 12V6ZM8 12L11 15L16 9",

  arrow: "M12 4V20M5 13L12 20L19 13",
  sun: "M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6 6M18 18L19 19M19 5L18 6M6 18L5 19",
  moon: "M20 14Q17 23 8 20A9 9 0 0 1 10 3Q6 14 20 14Z",
  search: "M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21",
  peaks: "M2 20L10 4L15 13L18 8L23 20ZM7 10L10 12L12 9M12 20L15 13",
  globe: "M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M2 12H22M12 2C6 6 6 18 12 22C18 18 18 6 12 2",
  trend: "M3 3V21H22M6 15L11 9L15 12L21 5",
  tune: "M5 3V8M5 12V21M12 3V13M12 17V21M19 3V6M19 10V21M3 8H7V12H3ZM10 13H14V17H10ZM17 6H21V10H17Z",
  db: "M3 6A9 3.5 0 1 0 21 6A9 3.5 0 1 0 3 6M3 6V18C3 23 21 23 21 18V6M3 12C3 17 21 17 21 12",
  info: "M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 11V17M12 7V7.3",
  antenna:
    "M12 9A2 2 0 1 0 12 13A2 2 0 1 0 12 9M7 6Q3 11 7 16M17 6Q21 11 17 16M4 3Q-2 11 4 19M20 3Q26 11 20 19M12 13L9 22M12 13L15 22M10 19H14",
  down: "M6 9L12 15L18 9",
  left: "M15 6L9 12L15 18",
  right: "M9 6L15 12L9 18",
  plus: "M4 12H20M12 4V20",
  minus: "M4 12H20",
  close: "M6 6L18 18M6 18L18 6",
  layers: "M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17",
  pin: "M12 22Q4 14 4 10A8 8 0 1 1 20 10Q20 14 12 22M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10",
  wind: "M3 8H12A3 3 0 1 0 9 5M2 12H19A3 3 0 1 0 16 9M4 16H13A3 3 0 1 1 10 19",
  fire: "M12 2C14 9 5 9 5 15A7 7 0 0 0 19 15Q19 10 16 8L15 11Q16 6 12 2ZM12 14Q7 20 12 22Q17 21 12 14",
  target: "M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12M2 12H6M18 12H22M12 2V6M12 18V22M12 12V12.2",
  expand: "M3 9V3H9M15 3H21V9M3 15V21H9M15 21H21V15",
  calendar: "M3 5H21V21H3ZM3 10H21M7 3V7M17 3V7",
  clock: "M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 6V12L16 14",
  play: "M6 4V20L20 12Z",
  pause: "M6 5H9V19H6ZM15 5H18V19H15Z",
  download: "M12 2V16M6 10L12 16L18 10M3 16V21H21V16",
  reset: "M3 10A9 9 0 1 1 4 17M3 4V10H9",
  cities: "M2 21H22M4 21V8H11M11 21V3H20V21M7 12V13M7 16V17M15 7H16M15 11H16M15 15H16",
  satellite:
    "M7 10L14 3L21 10L14 17ZM12 5L9 2L3 8L6 11M18 13L22 17L16 23L12 19M2 14A8 8 0 0 0 10 22M6 14L10 18",
  cloud: "M6 18A4 4 0 1 1 6 10A6 6 0 0 1 18 10A4 4 0 0 1 18 18Z",
};
const icon = (k) =>
  '<svg class="ico" viewBox="0 0 24 24" fill="' +
  (["play", "pause"].includes(k) ? "currentColor" : "none") +
  '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[k] +
  '"/></svg>';
all("[data-icon]").forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
const esc = (v) => String(v ?? "—").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const num = (n) => n != null && n !== "" && Number.isFinite(+n),
  fmt = (n, d = 1) => (num(n) ? Number(n).toLocaleString("en-US", { maximumFractionDigits: d }) : "—");
const names = {
  Islamabad: [33.694, 73.04, "n"],
  Rawalpindi: [33.6, 73.047, "w s"],
  Lahore: [31.55, 74.34, "s"],
  Faisalabad: [31.42, 73.08, "w"],
  Karachi: [24.86, 67, "w"],
  Peshawar: [34.01, 71.55, "w n"],
  Multan: [30.2, 71.47, "w s"],
  Gujranwala: [32.16, 74.19, "n"],
  Quetta: [30.18, 66.99, "w"],
  Hyderabad: [25.4, 68.37, ""],
};
const cities = Object.keys(names),
  modes = {
    reference: "Reference Only",
    lowcost: "Low-cost Raw",
    calibrated: "Reference-Calibrated Estimate",
  };
const pages = {
  observatory: ["Geo-Wind & Fire Map", "Hourly station readings, wind vectors and fire hotspots"],
  trends: [
    "20-Year Time Machine",
    "Satellite and ground series are shown separately, independent of sensor mode.",
  ],
  simulator: [
    "What-If Smog Policy Simulator",
    "Read-only scenario estimates from the policy model, independent of sensor mode.",
  ],
  explorer: [
    "Data Explorer",
    "Explore the warehouse by geography, station and hour, or inspect data quality.",
  ],
};
let view,
  mode = "reference",
  overview,
  snapshot,
  map,
  markers,
  labels,
  playing = false,
  playTimer,
  episodeTimer;
const baseDefault =
  location.protocol === "file:" || location.hostname.endsWith(".hatchable.site") || window.__HATCHABLE__
    ? "http://127.0.0.1:8000"
    : location.origin;
let base = localStorage.getItem("smoglysisOrigin") || baseDefault;
const pending = {},
  health = {};
function status() {
  const states = Object.values(health),
    ok = states.includes("ok"),
    err = states.includes("error");
  $("status").classList.toggle("ok", ok && !err);
  $("status").querySelector("span").textContent = err
    ? ok
      ? "API partial"
      : "API offline"
    : ok
      ? "API connected"
      : "Connecting";
}
async function request(route, q, done, failed, slot = route) {
  pending[slot]?.abort();
  const ctl = (pending[slot] = new AbortController()),
    post = route === "simulate";
  const timeout = setTimeout(() => ctl.abort("timeout"), 25000);
  health[slot] = "loading";
  status();
  try {
    const res = await fetch(base + "/api/" + route + (post ? "" : "?" + new URLSearchParams(q)), {
      signal: ctl.signal,
      ...(post
        ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(q) }
        : {}),
    });
    if (!res.ok) throw Error("HTTP " + res.status);
    const data = await res.json();
    if (pending[slot] !== ctl) return;
    if (
      !data ||
      data.detail ||
      (q.mode &&
        (data.mode !== q.mode ||
          ("is_model_estimate" in data && !!data.is_model_estimate !== (q.mode === "calibrated"))))
    )
      throw Error("Unexpected response or sensor mode");
    health[slot] = "ok";
    done(data);
  } catch (e) {
    if (pending[slot] !== ctl) return;
    health[slot] = "error";
    failed(e.name === "TypeError" ? "Connection unavailable" : String(e.message || e));
  } finally {
    clearTimeout(timeout);
    status();
  }
}
const offline = (msg = "Connection unavailable") =>
  '<div class="empty">' +
  esc(msg) +
  ' · <button class="link" onclick="settings()">API settings</button></div>';
function modal(title, html) {
  $("dialogTitle").textContent = title;
  $("content").innerHTML = html;
  $("dialog").showModal();
}
function settings() {
  modal(
    "FastAPI connection",
    '<p>Requests go directly from this browser to your FastAPI server. For local data, open this page on the computer running FastAPI. Allow this site’s origin in CORS and grant local network access if prompted.</p><form id="connect"><label>API origin<input required type="url" id="url" value="' +
      esc(base) +
      '"></label><div class="row"><button class="link" type="button" id="default">Use default</button><button class="primary">Save & retry</button></div></form><p class="note">Current page origin<br>' +
      esc(location.origin) +
      "</p>",
  );
  $("default").onclick = () => ($("url").value = baseDefault);
  $("connect").onsubmit = (e) => {
    e.preventDefault();
    const u = new URL($("url").value);
    if (!/^https?:$/.test(u.protocol)) return;
    localStorage.setItem("smoglysisOrigin", u.origin);
    location.reload();
  };
}
$("status").onclick = settings;
$("close").onclick = () => $("dialog").close();
$("methods").onclick = $("info").onclick = () =>
  modal(
    "Data sources & methods",
    '<p>SmogLysis · Pakistan Air-Quality Data Warehouse & Live Observatory</p><p>Reference Only uses US StateAir / AirNow. Low-cost Raw uses Clarity / AirGradient. Calibrated values are model estimates for low-cost sensors. An asterisk marks pooled fallback. ± MAE is the mean absolute error, not a confidence interval.</p><p>The warehouse inventory covers 5 reference and 331 low-cost stations, hourly data from 2021–2026, ERA5 weather, NASA FIRMS hotspots and monthly satellite rows from 2005–2024. Inventory totals from the project brief are shown when live totals are missing.</p><p>US EPA 2024 · EPA-454/B-24-002. The PM₂.₅ ceiling is 325.4 µg/m³ at AQI 500. Higher values extend the final interval beyond the AQI. Hourly values provide context, not official daily AQI reports.</p><p>Blue points locate cities. Station rings indicate reference monitors and dots indicate low-cost sensors. Wind arrows point downwind. Boundaries are for geographic context only.</p><p>The globe uses Blue Marble and night imagery via three-globe, with a cloud texture from three.js. City lights, orbital motion and cloud drift are illustrative. Select a city to see available station data.</p><button class="link" onclick="settings()">API settings</button>',
  );
const categories = [
  "Good",
  "Moderate",
  "USG",
  "Unhealthy",
  "Very Unhealthy",
  "Hazardous",
  "Beyond the AQI",
];
const colors = ["#16A34A", "#CA8A04", "#EA580C", "#DC2626", "#7E22CE", "#7F1D1D", "#7F1D1D"];
function aqi(pm) {
  if (!num(pm) || pm < 0) return null;
  const c = Math.floor(+pm * 10 + 1e-8) / 10;
  for (const [lo, hi, a, b] of [
    [0, 9, 0, 50],
    [9.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 125.4, 151, 200],
    [125.5, 225.4, 201, 300],
    [225.5, 325.4, 301, 500],
  ]) {
    if (c <= hi || b === 500)
      return Math.max(c > 325.4 ? 501 : 0, Math.round(a + ((c - lo) * (b - a)) / (hi - lo)));
  }
}
const indexAQ = (v) => (num(v) ? [50, 100, 150, 200, 300, 500, Infinity].findIndex((n) => v <= n) : -1);
$("keyRows").innerHTML = categories
  .map(
    (c, i) =>
      '<div title="' +
      (i === 2 ? "Unhealthy for sensitive groups" : c) +
      '"><i style="background:' +
      colors[i] +
      '"></i>' +
      c +
      "<span>" +
      ["0–50", "51–100", "101–150", "151–200", "201–300", "301–500", ">500"][i] +
      "</span></div>",
  )
  .join("");
// Warehouse inventory illustrations, kept separate from sensor indicators.
const plates = {
  cities:
    '<path d="M5 51V24L18 18V51 M18 51V9H35V51 M35 51V27H50V51 M2 51H55M26 9V3"/><path class="tint" d="M19 50V11H24V50M36 28H41V50H36Z"/><path d="M10 29h3m-3 6h3m-3 6h3M24 16h5m-5 6h5m-5 6h5m-5 6h5m-5 6h5M41 33h4m-4 6h4m-4 6h4"/>',
  antenna:
    '<path class="tint" d="M28 17L39 50H17Z"/><path d="M28 17L17 50M28 17L39 50M22 34L36 44H20L34 34H22M18 49H38M24 27h8M19 10Q11 18 19 26M37 10Q45 18 37 26M14 5Q2 18 14 31M42 5Q54 18 42 31"/><circle cx="28" cy="18" r="4"/>',
  db: '<path class="tint" d="M9 12H22V49L9 44ZM9 29Q28 37 47 29V33Q28 41 9 33Z"/><ellipse cx="28" cy="12" rx="19" ry="7"/><path d="M9 12V43C9 53 47 53 47 43V12M9 22C9 32 47 32 47 22M9 33C9 43 47 43 47 33M15 22h1M15 33h1M15 43h1"/>',
  cloud:
    '<path d="M9 26A12 12 0 1 1 32 18 M21 1V5M8 7L11 10M1 21H5M35 7L32 10"/><path class="tint" d="M13 41Q17 34 26 35Q34 23 44 30Q55 34 45 42Z"/><path d="M15 42a8 8 0 0 1 0-16h2a13 13 0 0 1 25 2a7 7 0 0 1 2 14ZM12 48H32M26 53H43"/>',
  fire: '<path class="tint" d="M25 50C7 45 9 31 31 9C28 30 13 35 25 50ZM34 50C42 40 38 35 43 30Q51 42 34 50Z"/><path d="M28 4C31 21 10 21 11 36C12 57 46 55 46 35Q46 24 39 20Q40 26 35 29Q40 14 28 4ZM28 29C29 35 21 35 21 43A8 8 0 0 0 37 42Q36 37 28 29ZM13 8V14M10 11H16M46 8V14M43 11H49"/>',
  satellite:
    '<g transform="rotate(-42 28 28)"><path class="tint" d="M1 19H16V34H1ZM40 19H55V34H40Z"/><path d="M20 15H36V36H20ZM16 19H1V34H16ZM40 19H55V34H40ZM8 19V34M48 19V34M1 26H20M36 26H55M24 21H32M18 40Q28 54 38 40ZM28 47V52M28 15V7M25 7H31"/></g>',
};
const plate = (k) =>
  '<svg class="plate" viewBox="0 0 56 56" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" fill="none" aria-hidden="true">' +
  plates[k] +
  "</svg>";
function metrics(t = {}) {
  $("metrics").innerHTML = [
    ["cities", "Cities", fmt(t.total_cities ?? 10)],
    ["antenna", "Stations", fmt(t.total_stations ?? 336)],
    ["db", "Hourly readings", num(t.hourly_rows) ? fmt(t.hourly_rows / 1e6, 2) + "M" : "1.86M"],
    ["cloud", "ERA5 hours", "466,560"],
    ["fire", "Fire hotspots", "628,198"],
    ["satellite", "Satellite rows", fmt(t.satellite_rows ?? 1920)],
  ]
    .map(
      ([k, label, n]) =>
        '<div class="metric" title="' +
        (k === "antenna"
          ? fmt(t.reference_stations ?? 5) +
            " reference · " +
            fmt(t.lowcost_stations ?? 331) +
            " low-cost"
          : label) +
        '"><div>' +
        label +
        "</div><strong>" +
        n +
        "</strong>" +
        plate(k) +
        "</div>",
    )
    .join("");
}

const calibrated = () => mode === "calibrated";
function modelStats(city) {
  const s = overview?.calibration_summary || {},
    list = Array.isArray(s) ? s : Object.values(s.by_city || s.cities || {}),
    row =
      list.find((v) => v?.city_name === city || v?.city === city) ??
      s.by_city?.[city] ??
      s.cities?.[city] ??
      s[city] ??
      s.overall ??
      (city && pooled(city) ? s.pooled : null) ??
      s;
  const m = row.cv_metrics || row;
  return (
    "± " +
    fmt(m.mae ?? m.mae_ug_m3 ?? m.cv_mae_ugm3 ?? m.mae_ugm3 ?? m.cv_mae ?? m.uncertainty_mae) +
    " µg/m³ MAE · R² " +
    fmt(m.r2 ?? m.cv_r2 ?? m.r2_score ?? m.r_squared, 3)
  );
}
function pooled(city) {
  return (
    calibrated() &&
    (overview?.cities?.some((c) => c.city_name === city && c.is_pooled_fallback) ||
      snapshot?.stations?.some((s) => s.city_name === city && s.calibration_fallback))
  );
}
function updateCal() {
  $("cal").hidden = !calibrated();
  $("mode").classList.toggle("wide", calibrated());
  $("cal").innerHTML =
    '<b class="badge">Model Estimate</b> Calibration · ' +
    modelStats() +
    " &nbsp; * Pooled fallback · Dashes indicate unavailable metrics.";
}
function fit() {
  const size = map.getSize();
  const z = Math.max(
    Math.log2(size.x / 128),
    Math.min(Math.log2(size.y / 12.6), Math.log2(size.x / 15)),
  );
  map.setMinZoom(Math.min(z, Math.max(4, Math.log2(size.x / 128))));
  map.setView([30.25, size.x < 460 ? 70.7 : 69.7], z, { animate: false });
}
function initMap() {
  if (map) {
    map.invalidateSize();
    return;
  }
  if (matchMedia("(max-width:760px)").matches) all("details.float").forEach((d) => (d.open = false));
  map = L.map("map", {
    zoomControl: false,
    zoomSnap: 0,
    zoomDelta: 0.75,
    maxZoom: 17,
    scrollWheelZoom: false,
    maxBounds: [
      [16.64, 45],
      [40.97, 92.8],
    ],
    maxBoundsViscosity: 1,
    attributionControl: false,
  });
  L.control
    .attribution({ prefix: false })
    .addTo(map)
    .addAttribution("Natural Earth · Terrain Tiles · Leaflet");
  const bounds = [
    [16.6361918784, 45],
    [40.97989807, 92.8125],
  ];
  L.imageOverlay("assets/relief.webp", bounds, { pane: "tilePane", zIndex: -1 }).addTo(map);
  const streets = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    minZoom: 8,
    maxZoom: 17,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  streets.addTo(map);
  // Place city dots below station symbols so a co-located station stays clickable.
  map.createPane("cityCenters").style.zIndex = 390;
  labels = L.layerGroup().addTo(map);
  markers = L.layerGroup().addTo(map);
  map.on("zoomend", drawMap);
  fit();
  map.on(
    "mousemove",
    (e) =>
      ($("position").textContent = e.latlng.lat.toFixed(3) + "° N   " + e.latlng.lng.toFixed(3) + "° E"),
  );
  map.on("mouseout", () => ($("position").textContent = ""));
  $("zin").onclick = () => map.zoomIn();
  $("zout").onclick = () => map.zoomOut();
  $("fit").onclick = resetCity;
  L.control.scale({ imperial: false, maxWidth: 105, position: "bottomright" }).addTo(map);
  cities
    .slice()
    .sort()
    .forEach((n) => $("goCity").add(new Option(n, n)));
  $("goCity").onchange = () => ($("goCity").value ? focusCity($("goCity").value) : resetCity());
  map.on("dragstart", clearCity);
  map.on("click", clearCity);
  $("expand").onclick = () => {
    $("mapPanel").classList.toggle("full");
    map.invalidateSize();
    fit();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("landscape").hidden) return closeRelief();
    if (!$("profile").hidden) return clearCity();
    if ($("mapPanel").classList.contains("full")) $("expand").click();
  });
  new ResizeObserver(() => {
    if (view === "observatory") {
      map.invalidateSize();
      if (!chosen) fit();
    }
  }).observe($("map"));
  for (const k of ["station", "fire", "wind"]) $(k).onchange = drawMap;
}
const validPoint = (r) =>
  num(r.latitude) && num(r.longitude) && Math.abs(r.latitude) <= 90 && Math.abs(r.longitude) <= 180;
const place = (coords, html, opts = {}) =>
  L.marker(coords, { icon: L.divIcon({ html, className: "", iconSize: [0, 0] }), ...opts }).addTo(
    labels,
  );
function drawMap() {
  if (!map) return;
  renderCity();
  updateCities();
  labels.clearLayers();
  markers.clearLayers();
  if (map.getZoom() < 7.5) {
    for (const [x, y, label, cls = ""] of [
      [28.33, 68.5, "Pakistan", "home"],
      [33.15, 63, "Afghanistan"],
      [28.2, 78.35, "India"],
      [28.7, 58, "Iran"],
      [23.6, 63.6, "Arabian Sea", "sea"],
      [36.35, 81, "China"],
      [38.6, 60, "Turkmenistan"],
    ]) {
      if (map.getSize().x < 600 && label !== "Pakistan" && cls !== "sea") continue;
      place([x, y], '<div class="geo ' + cls + '">' + label + "</div>", {
        interactive: false,
        keyboard: false,
      });
    }
  }
  if ($("fire").checked)
    for (const f of snapshot?.fire_regions || []) {
      if (![f.min_lat, f.min_lon, f.max_lat, f.max_lon].every(num)) continue;
      L.rectangle(
        [
          [f.min_lat, f.min_lon],
          [f.max_lat, f.max_lon],
        ],
        { weight: 1.6, dashArray: "6 4", color: "#805537", fillOpacity: 0.08 },
      )
        .bindPopup(
          "<b>" +
            esc(f.region_name) +
            "</b><br>" +
            fmt(f.hotspot_count, 0) +
            " hotspots · " +
            fmt(f.high_confidence_count, 0) +
            " high confidence<br>Mean FRP " +
            fmt(f.avg_frp) +
            " MW",
        )
        .addTo(markers);
    }
  for (const name of cities) {
    const r = snapshot?.cities?.find((c) => c.city_name === name),
      [lat, lng, dir] = names[name],
      coords = r && validPoint(r) ? [+r.latitude, +r.longitude] : [lat, lng];
    const title = name + (pooled(name) ? "*" : "");
    const info = r
      ? "<br>" +
        esc(modes[mode]) +
        "<br>PM₂.₅ " +
        fmt(r.display_pm25) +
        " µg/m³" +
        (calibrated() ? "<br>Model Estimate · " + modelStats(name) : "") +
        "<br>" +
        fmt(r.temperature) +
        " °C · " +
        fmt(r.humidity) +
        "% RH · " +
        fmt(r.rain_mm) +
        " mm rain<br>Wind " +
        fmt(r.wind_speed) +
        " m/s from " +
        fmt(r.wind_direction) +
        "°" +
        (r.is_foggy ? " · Fog" : "") +
        (r.is_inversion_proxy ? " · Inversion proxy" : "")
      : "<br>No hourly data loaded";
    if (map.getZoom() < 7.5 || !snapshot)
      place(coords, '<div class="place ' + dir + '"><b></b><span>' + title + "</span></div>", {
        title: name,
        pane: "cityCenters",
        zIndexOffset: -500,
      }).on("click", () => focusCity(name));
    if ($("wind").checked && r && num(r.wind_direction) && r.wind_speed > 0)
      place(
        coords,
        '<span class="air" style="transform:translate(-14px,-35px) rotate(' +
          (+r.wind_direction + 180) +
          'deg);width:26px">↑</span>',
        { title: "Wind in " + name },
      ).bindPopup("<b>" + title + "</b>" + info);
  }
  if ($("station").checked)
    for (const s of snapshot?.stations || []) {
      const ref = mode === "reference";
      if (s.station_type !== (ref ? "Reference" : "Low-cost") || !validPoint(s)) continue;
      const pm = calibrated() ? s.calibrated_pm25 : s.hour_pm25;
      let v = calibrated() ? s.calibrated_aqi : s.aqi;

      if (!num(v) && !num(pm)) continue;
      if (!num(v) || pm > 325.4 || pm == 325.4) v = aqi(pm);
      const cat = indexAQ(v);
      if (cat < 0) continue;
      const tag =
        v > 500
          ? categories[6]
          : ((calibrated() ? s.calibrated_category : s.category_name) ?? categories[cat]);
      const xy = [s.latitude, s.longitude],
        color = colors[cat];
      if (ref)
        L.circleMarker(xy, {
          radius: 10,
          fillOpacity: 1,
          fillColor: "white",
          color,
          weight: 2,
          interactive: false,
        }).addTo(markers);
      L.circleMarker(xy, {
        radius: ref ? 7 : 4,
        weight: ref ? 1.5 : 1,
        color: "white",
        fillColor: color,
        fillOpacity: 1,
      })
        .bindPopup(
          "<b>" +
            esc(s.station_name) +
            (calibrated() && (s.calibration_fallback || pooled(s.city_name)) ? "*" : "") +
            "</b><br>" +
            esc(s.station_type) +
            " · " +
            esc(s.data_source) +
            "<br>AQI " +
            fmt(v, 0) +
            " · " +
            esc(tag) +
            "<br>PM₂.₅ " +
            fmt(pm) +
            " µg/m³" +
            (s.is_interpolated ? " · Interpolated" : "") +
            (calibrated() ? "<br>Model Estimate · " + modelStats(s.city_name) : ""),
        )
        .addTo(markers);
    }
}
const pad = (n) => String(n).padStart(2, "0"),
  fill = (el) => el.style.setProperty("--fill", (100 * (el.value - el.min)) / (el.max - el.min) + "%");
document.querySelector(".ticks").innerHTML = [0, 3, 6, 9, 12, 15, 18, 21, 23]
  .map((n) => '<span style="left:' + (100 * n) / 23 + '%">' + pad(n) + "</span>")
  .join("");
function timeUI() {
  $("dayLabel").textContent = new Date($("day").value + "T00:00:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  $("hourLabel").textContent = pad($("hour").value) + ":00";
  fill($("hour"));
  $("next").disabled = $("day").value === $("day").max;
  $("prev").disabled = $("day").value === $("day").min;
  $("play").innerHTML = playing ? icon("pause") + "Pause replay" : icon("play") + "Play Nov 2024";
}
function stop() {
  playing = false;
  clearTimeout(playTimer);
  timeUI();
}
function loadMap() {
  timeUI();
  snapshot = null;
  drawMap();
  $("mapNote").textContent = "Loading hourly observations…";
  request(
    "map",
    { mode, date: $("day").value, hour: $("hour").value },
    (data) => {
      snapshot = data;
      drawMap();
      $("mapNote").textContent =
        "Blue points locate cities · " +
        (mode === "reference" ? "Rings show reference stations" : "Dots show low-cost stations") +
        " · Wind arrows point downwind." +
        (!data.stations?.some(
          (s) =>
            s.station_type === (mode === "reference" ? "Reference" : "Low-cost") &&
            num(calibrated() ? s.calibrated_pm25 : s.hour_pm25),
        )
          ? " No station readings for this selection."
          : "");
      if (playing)
        playTimer = setTimeout(() => {
          if ($("day").value === "2024-11-30") return stop();
          $("day").stepUp();
          loadMap();
        }, 900);
    },
    () => {
      stop();
      $("mapNote").innerHTML =
        'City locations only · Hourly layers unavailable. <button class="link" onclick="settings()">Connect FastAPI</button>';
    },
  );
}
$("play").onclick = () => {
  if (playing) return stop();
  playing = true;
  $("day").value = "2024-11-01";
  loadMap();
};
$("day").onchange = () => {
  if (!$("day").value || !$("day").validity.valid) $("day").value = "2024-11-15";
  stop();
  loadMap();
};
$("prev").onclick = () => {
  $("day").stepDown();
  $("day").onchange();
};
$("next").onclick = () => {
  $("day").stepUp();
  $("day").onchange();
};
$("hour").oninput = () => {
  stop();
  pending.map?.abort();
  pending.map = null;
  snapshot = null;
  drawMap();
  $("mapNote").textContent = "Loading hourly observations…";
  playTimer = setTimeout(loadMap, 180);
};

const pretty = (k) =>
  ({
    pm25_avg: "Mean PM₂.₅ · µg/m³",
    avg_pm25: "Mean PM₂.₅ · µg/m³",
    station_name: "Station",
    city_name: "City",
    station_type: "Sensor type",
    hour_pm25: "PM₂.₅ · µg/m³",
    zone_type: "Zone",
    completeness_pct: "Complete %",
    interpolated_pct: "Interpolated %",
  })[k] ||
  k
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/pm25/i, "PM₂.₅");
const value = (v, k) =>
  v == null
    ? "—"
    : typeof v === "number"
      ? fmt(v, k.includes("p_value") ? 7 : 3)
      : typeof v === "object"
        ? JSON.stringify(v)
        : String(v);
function table(id, rows, cols, action, render = {}, customSort = null) {
  const box = $(id);
  if (!rows?.length) {
    box.innerHTML = '<p class="empty">No rows for this selection.</p>';
    return;
  }
  cols ??= Object.fromEntries([...new Set(rows.flatMap(Object.keys))].map((k) => [k, pretty(k)]));
  const keys = Object.keys(cols);
  let sort,
    dir = 1;
  function paint() {
    box.innerHTML =
      '<div class="scroll"><table><thead><tr>' +
      keys
        .map(
          (k) =>
            "<th><button>" +
            esc(cols[k]) +
            " " +
            (k === sort ? (dir === 1 ? "↑" : "↓") : "↕") +
            "</button></th>",
        )
        .join("") +
      "</tr></thead><tbody>" +
      rows
        .map(
          (r) =>
            "<tr>" +
            keys
              .map((k, i) => {
                let v = render[k] ? render[k](r) : esc(value(r[k], k));
                return (
                  '<td data-label="' +
                  esc(cols[k]) +
                  '">' +
                  (action && !i ? '<button class="link">' + v + " ›</button>" : v) +
                  "</td>"
                );
              })
              .join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table></div>";
    box.querySelectorAll("th button").forEach(
      (el, i) =>
        (el.onclick = () => {
          const k = keys[i];
          if (customSort) {
            customSort(k);
            return;
          }
          dir = sort === k ? -dir : 1;
          sort = k;
          rows.sort((a, b) =>
            a[k] == null
              ? 1
              : b[k] == null
                ? -1
                : num(a[k]) && num(b[k])
                  ? dir * (a[k] - b[k])
                  : dir * String(a[k]).localeCompare(String(b[k]), "en", { numeric: true }),
          );
          paint();
        }),
    );
    const sortButtons = Array.from(box.querySelectorAll("th button"));
    box.insertAdjacentHTML(
      "afterbegin",
      '<div class="mobileSort"><select aria-label="Sort field"><option value="">Sort by</option>' +
        keys.map((k, i) => '<option value="' + i + '">' + esc(cols[k]) + "</option>").join("") +
        '</select><button aria-label="Reverse sort" disabled>↕</button></div>',
    );
    const picker = box.querySelector(".mobileSort select"),
      reverse = box.querySelector(".mobileSort button");
    if (sort) {
      picker.value = keys.indexOf(sort);
      reverse.textContent = dir > 0 ? "↑" : "↓";
      reverse.disabled = false;
    }
    picker.onchange = () => {
      if (picker.value !== "") sortButtons[picker.value].click();
      else reverse.disabled = true;
    };
    reverse.onclick = () => sortButtons[picker.value].click();
    if (action)
      box.querySelectorAll("tbody tr").forEach((tr, i) => (tr.onclick = () => action(rows[i])));
  }
  paint();
}
const cityCols = {
  city_name: "City",
  province: "Province",
  valid_days: "Valid days",
  pm25_avg: "Mean PM₂.₅ (µg/m³)",
  who_exceedance_pct: "WHO exceed. %",
  neqs_exceedance_pct: "NEQS exceed. %",
  unhealthy_days: "Unhealthy days",
};
function summary() {
  const rows =
      overview?.cities ??
      cities.map((city_name) => ({ city_name, province: provincesByCity[city_name] })),
    cols = { ...cityCols };
  if (calibrated()) {
    cols.calibrated_days = "Calibrated days";
    cols.model = "Model Estimate · error & fit";
  }
  $("csv").disabled = !overview?.cities?.length;
  $("scope").textContent = modes[mode] + " · Full record";
  const maxPM = Math.max(1, ...rows.map((c) => +c.pm25_avg || 0));
  table(
    "summary",
    rows,
    cols,
    (r) => {
      const c = names[r.city_name];
      if (!c) return;
      closeRelief();
      focusCity(r.city_name);
      $("mapPanel").scrollIntoView({ block: "center" });
    },
    {
      city_name: (r) => placeCell(r.city_name) + (pooled(r.city_name) ? "*" : ""),
      model: (r) => modelStats(r.city_name),
      pm25_avg: (r) => barCell(r.pm25_avg, maxPM),
      who_exceedance_pct: (r) => barCell(r.who_exceedance_pct, 100),
      neqs_exceedance_pct: (r) => barCell(r.neqs_exceedance_pct, 100),
    },
  );
  $("summaryNote").textContent = overview
    ? "Select a city to focus the map. " +
      (calibrated() ? "* Pooled fallback. Model estimates only." : "")
    : "Showing the warehouse city list. Statistics require a connection to FastAPI.";
  renderEpisodes(overview?.top_episodes);
}
$("csv").onclick = () => {
  const cell = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@-]/, "’$&")
      .replaceAll('"', '""') +
    '"';
  const rows = Array.from($("summary").querySelectorAll("tr"), (tr, i) =>
    [
      i ? modes[mode] : "Sensor mode",
      ...Array.from(tr.cells, (c) => c.textContent.replace(/ [↓↑↕›]$/, "")),
    ]
      .map(cell)
      .join(","),
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv" }));
  a.download = "SmogLysis-" + mode + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
};
function loadOverview() {
  overview = null;
  metrics();
  updateCal();
  summary();
  request(
    "overview",
    { mode },
    (d) => {
      overview = d;
      metrics(d.totals);
      summary();
      updateCal();
      drawMap();
    },
    () => {
      $("episodes").innerHTML = offline();
    },
  );
}
const shades = ["#649bff", "#e8f0fd"];
let trendResult,
  fromYear = 2005,
  daily = [],
  trendError = "";
const enabled = { history: [true, true, true], episode: [true, true, true] };
const episodeDay = (i) => new Date(Date.UTC(2024, 9, 7 + i)).toISOString().slice(0, 10);
const dateText = (day, monthOnly = false) =>
  new Date(day + "T00:00:00Z").toLocaleString("en-GB", {
    timeZone: "UTC",
    month: "short",
    year: "numeric",
    ...(monthOnly ? {} : { day: "numeric" }),
  });
const monthly = (i) => dateText(2005 + Math.floor(i / 12) + "-" + pad((i % 12) + 1) + "-01", true);
function chart(id, series, start, end, dual = false) {
  const root = $(id),
    state = enabled[id],
    length = end - start;
  const W = Math.max(290, Math.round(root.clientWidth || 1100)),
    H = W < 600 ? 248 : Math.min(334, Math.round(240 + W * 0.068)),
    left = W < 520 ? 36 : 54,
    right = dual ? (W < 520 ? 42 : 58) : 22,
    bottom = H - 31,
    top = 18;
  const colors = [
    shades[0],
    shades[1],
    document.documentElement.dataset.theme === "dark" ? "#a89d82" : "#826b46",
  ];
  const x = (i) => left + ((i - start) / length) * (W - left - right);
  const labels = dual ? (i) => dateText(episodeDay(i)) : monthly;
  const scale = [0, 1].map((axis) => {
    let max = 1;
    series.forEach((s, j) => {
      if (state[j] && Number(dual && j > 0) === axis)
        for (let k = start; k <= end; k++) if (num(s.data[k])) max = Math.max(max, +s.data[k]);
    });
    const step = 10 ** Math.floor(Math.log10(max / 4));
    return Math.ceil(max / (4 * step)) * 4 * step;
  });
  const y = (v, j) => bottom - ((bottom - top) * v) / scale[+(dual && j > 0)];
  let grid = "",
    traces = "";
  for (let i = 0; i <= 4; i++) {
    const q = bottom - ((bottom - top) * i) / 4;
    grid +=
      '<path d="M' +
      left +
      " " +
      q +
      "H" +
      (W - right) +
      '" class="gridline"/><text x="' +
      (left - 9) +
      '" y="' +
      (q + 4) +
      '" text-anchor="end">' +
      fmt((scale[0] * i) / 4) +
      "</text>";
    if (dual)
      grid +=
        '<text x="' +
        (W - right + 6) +
        '" y="' +
        (q + 4) +
        '">' +
        fmt((scale[1] * i) / 4, 0) +
        "</text>";
  }
  const ticks = W < 560 ? 3 : W < 900 ? 5 : 7;
  for (let t = 0; t <= ticks; t++) {
    let k = start + Math.round((t * length) / ticks);
    let label = dual ? labels(k).slice(0, -5) : monthly(k).slice(-4);
    if (!dual && length < 90 && ticks > 4) {
      if (t >= 5) break;
      k = start + 12 * t;
      label = monthly(k).slice(-4);
    }
    grid += '<text x="' + x(k) + '" y="' + (H - 5) + '" text-anchor="middle">' + esc(label) + "</text>";
  }
  series.forEach(({ data }, j) => {
    if (!state[j]) return;
    let path = "",
      area = "",
      prev = null,
      first = null;
    function close() {
      if (first !== null) {
        area += " L" + x(prev) + " " + bottom + " L" + x(first) + " " + bottom + " Z ";
        if (first === prev)
          traces +=
            '<circle fill="' +
            colors[j] +
            '" cx="' +
            x(prev) +
            '" cy="' +
            y(data[prev], j) +
            '" r="3"/>';
      }
      first = null;
    }
    for (let k = start; k <= end; k++) {
      if (!num(data[k])) {
        close();
        continue;
      }
      const cmd = (first == null ? "M" : "L") + x(k).toFixed(1) + " " + y(data[k], j).toFixed(1) + " ";
      if (first === null) first = k;
      area += cmd;
      path += cmd;
      prev = k;
    }
    close();
    if (!j) traces += '<path d="' + area + '" fill="url(#shade-' + id + ')"/>';
    traces +=
      '<path d="' +
      path +
      '" stroke="' +
      colors[j] +
      '" stroke-width="' +
      (j === 0 ? 2.25 : 1.85) +
      '" stroke-linejoin="round" stroke-linecap="round" fill="none"/>';
  });
  root.innerHTML =
    '<div class="plotKeys">' +
    series
      .map(
        (s, j) =>
          '<button data-line="' +
          j +
          '" aria-pressed="' +
          state[j] +
          '"><i style="background:' +
          colors[j] +
          '"></i>' +
          s.label +
          "</button>",
      )
      .join("") +
    '</div><div class="plot" tabindex="0" role="group" aria-label="Use the arrow keys to read values"><svg viewBox="0 0 ' +
    W +
    " " +
    H +
    '"><defs><linearGradient id="shade-' +
    id +
    '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' +
    colors[0] +
    '" stop-opacity=".36"/><stop offset="1" stop-color="' +
    colors[0] +
    '" stop-opacity=".012"/></linearGradient><clipPath id="clip-' +
    id +
    '"><rect x="0" y="0" width="' +
    W +
    '" height="' +
    H +
    '"/></clipPath></defs>' +
    grid +
    '<g clip-path="url(#clip-' +
    id +
    ')">' +
    traces +
    '</g><g class="readLine"></g></svg><div class="tip" hidden></div></div>';
  // Resolve SVG fragment references against this page even at the FastAPI root.
  if (document.querySelector("base")) {
    const here = location.href.split("#")[0];
    for (const el of root.querySelectorAll('[clip-path],path[fill^="url("]')) {
      const attr = el.hasAttribute("clip-path") ? "clip-path" : "fill";
      el.setAttribute(attr, el.getAttribute(attr).replace("url(#", "url(" + here + "#"));
    }
  }
  const find = (q) => root.querySelector(q),
    plot = find(".plot"),
    line = find(".readLine"),
    tip = find(".tip");
  let cursor = end;
  function follow(i, hover = false) {
    cursor = i;
    if (dual) find("clipPath rect").setAttribute("width", x(i) + 1);
    line.innerHTML =
      '<path stroke="currentColor" opacity=".7" stroke-dasharray="3 4" d="M' +
      x(i) +
      " " +
      top +
      " V" +
      bottom +
      '"/>' +
      series
        .map((s, j) =>
          state[j] && num(s.data[i])
            ? '<circle cx="' +
              x(i) +
              '" cy="' +
              y(s.data[i], j) +
              '" r="4" fill="' +
              colors[j] +
              '" stroke="var(--paper)" stroke-width="1.4"/>'
            : "",
        )
        .join("");
    tip.hidden = !hover;
    if (hover) {
      tip.innerHTML =
        "<b>" +
        labels(i) +
        "</b>" +
        series
          .map((s, j) =>
            state[j]
              ? "<div><span>" + s.label.split(" ·")[0] + "</span><b>" + fmt(s.data[i]) + "</b></div>"
              : "",
          )
          .join("");
      tip.style.left =
        Math.min(
          W - tip.offsetWidth - 2,
          Math.max(2, x(i) + (x(i) > W / 2 ? -tip.offsetWidth - 12 : 12)),
        ) + "px";
    }
  }
  root.follow = follow;
  const point = (e) =>
    Math.round(
      start +
        Math.min(
          1,
          Math.max(0, (e.clientX - plot.getBoundingClientRect().left - left) / (W - left - right)),
        ) *
          length,
    );
  plot.onpointermove = (e) => {
    if (!dual) follow(point(e), true);
  };
  plot.onpointerleave = plot.onblur = () => {
    tip.hidden = true;
    if (!dual) line.replaceChildren();
  };
  plot.onclick = (e) => {
    if (dual) {
      $("frame").value = point(e);
      $("frame").oninput();
    } else follow(point(e), true);
  };
  plot.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const k = Math.max(
      start,
      Math.min(end, (dual ? +$("frame").value : cursor) + (e.key === "ArrowRight" ? 1 : -1)),
    );
    if (dual) {
      $("frame").value = k;
      $("frame").oninput();
    } else follow(k, true);
  };
  root.querySelectorAll("[data-line]").forEach(
    (b, j) =>
      (b.onclick = () => {
        if (state[j] && state.filter(Boolean).length === 1) return;
        state[j] = !state[j];
        chart(id, series, start, end, dual);
      }),
  );
  if (dual) follow(+$("frame").value);
}
function trendCards(rows) {
  if (!rows.length) return '<p class="note">No trend tests returned.</p>';
  return (
    '<div class="tests">' +
    rows
      .map((row, i) => {
        const entries = Object.entries(row).filter(
          ([k, v]) => v != null && !["source", "city_name", "station_type", "city"].includes(k),
        );
        const name = row.station_type || (row.source === "satellite" ? "Satellite" : "Ground");
        return (
          "<details><summary><span>" +
          icon(row.source === "satellite" ? "satellite" : "antenna") +
          esc(name) +
          "</span>" +
          icon("down") +
          '</summary><div class="testFacts">' +
          entries
            .map(
              ([k, v]) =>
                "<div><span>" +
                esc(
                  pretty(k)
                    .replace(/ugm3/i, "µg/m³")
                    .replace(/per yr/i, "per year")
                    .replace(/p value/i, "p-value"),
                ) +
                "</span><b>" +
                esc(v) +
                "</b></div>",
            )
            .join("") +
          "</div></details>"
        );
      })
      .join("") +
    "</div>"
  );
}
function plotHistory() {
  if (view !== "trends") return;
  const city = $("trendCity").value;
  $("historyCity").textContent = city + " · " + fromYear + " – 2026";
  all("#spanButtons button").forEach((b) =>
    b.setAttribute("aria-pressed", +b.dataset.from === fromYear),
  );
  const r = trendResult;
  if (!r) {
    $("history").innerHTML = trendError
      ? coveragePreview()
      : '<p class="empty">Loading monthly records…</p>';
    $("mk").innerHTML = "";
    $("seasons").replaceChildren();
    return;
  }
  const monthlySeries = (rows) =>
    Object.fromEntries(rows.map((a) => [(a.year - 2005) * 12 + Number(a.month) - 1, a.pm25]));
  const series = [
    { label: "Satellite", data: monthlySeries(r.satellite_monthly || []) },
    ...["Reference", "Low-cost"].map((label) => ({
      label,
      data: monthlySeries((r.ground_monthly || []).filter((m) => m.station_type === label)),
    })),
  ];
  const first = (fromYear - 2005) * 12;
  seasonal(series, first);
  if (series.some((s) => Object.entries(s.data).some(([k, v]) => +k >= first && num(v))))
    chart("history", series, first, 263);
  else $("history").innerHTML = '<p class="empty">No monthly observations for this period.</p>';
  const rows = ["satellite", "ground"].flatMap((source) =>
    (r.mann_kendall?.[source] || []).map((t) => ({ source, ...t })),
  );
  $("mk").innerHTML =
    '<div class="minor">Mann–Kendall trend test <small>Full series</small></div>' + trendCards(rows);
  $("mk")
    .querySelectorAll("details")
    .forEach((box, i) => {
      const entries = Object.entries(rows[i]).filter(([k, v]) => v != null);
      const get = (re) => entries.find(([k]) => re.test(k))?.[1];
      const slope = get(/^(pm25.*slope|sens?_slope|slope)/i),
        p = get(/^(pm25.*p_?value|p_?value|pval)/i),
        trend = get(/^(pm25.*trend|trend)/i);
      const per = /month/i.test(entries.find(([k]) => /slope/i.test(k))?.[0] || "")
        ? " / mo"
        : /annual|_yr|year/i.test(entries.find(([k]) => /slope/i.test(k))?.[0] || "")
          ? " / yr"
          : "";
      if (!num(slope) && !num(p) && rows[i].n_months != null) {
        const period =
          rows[i].years || [rows[i].start_date, rows[i].end_date].filter(Boolean).join(" – ");
        box
          .querySelector("summary")
          .insertAdjacentHTML(
            "beforeend",
            '<div class="brief"><span>Months<b>' +
              esc(rows[i].n_months) +
              "</b></span><span>Period<b>" +
              esc(period || "—") +
              '</b></span></div><small class="testResult">Station statistics</small>',
          );
        return;
      }
      box
        .querySelector("summary")
        .insertAdjacentHTML(
          "beforeend",
          '<div class="brief"><span>Sen’s slope<b>' +
            (+slope > 0 ? "+" : "") +
            fmt(slope, 5) +
            per +
            "</b></span><span>p-value<b>" +
            esc(p) +
            '</b></span></div><small class="testResult">' +
            esc(trend || "Full statistics") +
            "</small>",
        );
    });
}
function coveragePreview() {
  const a = Math.max(2005, fromYear),
    pct = (y) => Math.min(100, Math.max(0, ((y - a) * 100) / (2027 - a)));
  return (
    '<div class="coverage"><div class="row"><strong>Warehouse coverage</strong><small>Available date ranges</small></div>' +
    [
      ["Satellite", 2005, 2024],
      ["Ground", 2021, 2026],
    ]
      .map(
        ([label, f, l]) =>
          '<div class="coverageRow"><span>' +
          label +
          '</span><div><i style="left:' +
          pct(f) +
          "%;width:" +
          (pct(l + 1) - pct(f)) +
          '%"></i></div><b>' +
          f +
          "–" +
          l +
          "</b></div>",
      )
      .join("") +
    "</div>" +
    offline("Connect FastAPI to plot monthly concentrations")
  );
}
all("#spanButtons button").forEach(
  (b) =>
    (b.onclick = () => {
      fromYear = +b.dataset.from;
      plotHistory();
    }),
);
function trends() {
  const city = $("trendCity").value;
  trendResult = null;
  trendError = "";
  plotHistory();
  request(
    "trends",
    { city },
    (r) => {
      trendResult = r;
      plotHistory();
      if (city === "Lahore") episode(r);
    },
    (e) => {
      trendError = e;
      plotHistory();
      if (city === "Lahore") episode(null);
    },
  );
  if (city !== "Lahore" && !daily.some(Boolean))
    request("trends", { city: "Lahore" }, episode, () => episode(null), "lahore");
}
function drawEpisode() {
  if (!daily.some(Boolean)) return;
  chart(
    "episode",
    [
      ["PM₂.₅ · µg/m³ (left)", "pm25_avg"],
      ["Pakistan · fires (right)", "punjab_pk_fires"],
      ["India · fires (right)", "punjab_in_fires"],
    ].map(([label, k]) => ({ label, data: daily.map((d) => d?.[k]) })),
    0,
    135,
    true,
  );
  paintEpisode();
}
function stopReplay() {
  clearInterval(episodeTimer);
  episodeTimer = null;
  $("replay").innerHTML = icon("play") + "Replay episode";
}
function episode(data) {
  stopReplay();
  daily = Array.from({ length: 136 }, (_, i) =>
    data?.lahore_136d_episode?.find((d) => d.full_date.slice(0, 10) === episodeDay(i)),
  );
  $("replay").disabled = $("frame").disabled = !daily.some(Boolean);
  if ($("frame").disabled) {
    $("episode").innerHTML = data
      ? '<p class="empty">No episode records returned.</p>'
      : offline("Daily pollution and fire counts require FastAPI");
    $("reading").replaceChildren();
    return;
  }
  $("frame").value = 135;
  drawEpisode();
}
function paintEpisode() {
  const i = +$("frame").value,
    d = daily[i];
  fill($("frame"));
  $("episode").follow?.(i);
  $("reading").innerHTML = [
    ["Day " + (i + 1) + " of 136", dateText(episodeDay(i))],
    ["PM₂.₅ · µg/m³", fmt(d?.pm25_avg)],
    ["Punjab, PK · fires", fmt(d?.punjab_pk_fires)],
    ["Punjab, IN · fires", fmt(d?.punjab_in_fires)],
  ]
    .map(([k, v]) => "<div>" + k + "<b>" + v + "</b></div>")
    .join("");
}
$("trendCity").onchange = trends;
$("frame").oninput = () => {
  stopReplay();
  paintEpisode();
};
$("replay").onclick = () => {
  if (episodeTimer) return stopReplay();
  if (+$("frame").value === 135) $("frame").value = 0;
  paintEpisode();
  $("replay").innerHTML = icon("pause") + "Pause";
  episodeTimer = setInterval(() => {
    $("frame").stepUp();
    paintEpisode();
    if (+$("frame").value === 135) stopReplay();
  }, 220);
};
let lastWidth = 0;
new ResizeObserver(([entry]) => {
  const w = Math.round(entry.contentRect.width);
  if (view === "trends" && w && w !== lastWidth) {
    lastWidth = w;
    plotHistory();
    drawEpisode();
  }
}).observe($("history"));
let seasonSource = 0;
function seasonal(series, first) {
  const box = $("seasons"),
    years = 22 - first / 12;
  const available = series.map((s) => Object.entries(s.data).some(([k, v]) => +k >= first && num(v)));
  if (!available.some(Boolean)) {
    box.replaceChildren();
    return;
  }
  const current = available[seasonSource] ? seasonSource : available.indexOf(true);
  const values = series[current].data;
  const max = Math.max(
    10,
    Math.ceil(
      Math.max(
        ...Object.entries(values)
          .filter(([k, v]) => +k >= first && num(v))
          .map(([, v]) => +v),
      ) / 10,
    ) * 10,
  );
  let grid = "<span></span>";
  for (let y = fromYear; y <= 2026; y++)
    grid += '<span class="yr">' + (years > 12 ? "’" + String(y).slice(-2) : y) + "</span>";
  let last = -1;
  for (let m = 0; m < 12; m++) {
    grid += '<span class="mon">' + monthly(m).slice(0, 3) + "</span>";
    for (let k = first + m; k < 264; k += 12) {
      const v = values[k];
      if (num(v)) last = Math.max(last, k);
      grid +=
        '<i data-index="' +
        k +
        '" ' +
        (num(v)
          ? 'style="--pct:' + Math.round(Math.max(0.06, v / max) * 100) + '%"'
          : 'class="absent"') +
        "></i>";
    }
  }
  box.innerHTML =
    '<div class="row"><h3>Seasonal patterns</h3><select aria-label="Monthly grid source">' +
    series
      .map(
        (s, j) =>
          '<option value="' +
          j +
          '" ' +
          (available[j] ? "" : "disabled ") +
          (j === current ? "selected" : "") +
          ">" +
          s.label +
          "</option>",
      )
      .join("") +
    '</select></div><div class="heatGrid" style="--years:' +
    years +
    '" role="group" tabindex="0" aria-label="Monthly PM₂.₅ by year. Use arrow keys to explore.">' +
    grid +
    '</div><div class="row heatKey"><b aria-live="polite"></b><span>0 <i></i> ' +
    fmt(max) +
    ' µg/m³ <em class="absent"></em> No data</span></div>';
  const select = box.querySelector("select"),
    plot = box.querySelector(".heatGrid");
  select.onchange = () => {
    seasonSource = +select.value;
    seasonal(series, first);
    box.querySelector("select").focus({ preventScroll: true });
  };
  function read(k) {
    if (k < first || k >= 264) return;
    last = k;
    plot.querySelector(".picked")?.classList.remove("picked");
    plot.querySelector('[data-index="' + k + '"]').classList.add("picked");
    box.querySelector("b").textContent =
      monthly(k) + " · " + (num(values[k]) ? fmt(values[k]) + " µg/m³" : "No data");
  }
  plot.onpointerover = plot.onclick = (e) => {
    if (e.target.dataset.index) read(+e.target.dataset.index);
  };
  plot.onkeydown = (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -12, ArrowRight: 12 }[e.key];
    if (!step) return;
    e.preventDefault();
    read(last + step);
  };
  read(last);
}
const scenario = {
  fire_reduction_pct: ["Fire reduction", 0, 100, 1, 0, "%"],
  avg_wind: ["Wind speed", 0, 20, 0.1, 2, " m/s"],
  avg_temp: ["Temperature", -10, 50, 1, 20, " °C"],
  avg_humidity: ["Humidity", 0, 100, 1, 65, "%"],
  rain_mm: ["Rainfall", 0, 200, 0.5, 0, " mm"],
  foggy_hours: ["Foggy hours", 0, 24, 1, 0, " h"],
  inversion_hours: ["Inversion hours", 0, 24, 1, 4, " h"],
  month: ["Month", 1, 12, 1, 11, ""],
};
const flags = {
  is_smog_emergency: "Smog emergency",
  is_eid: "Eid",
  is_ramadan: "Ramadan",
  is_weekend: "Weekend",
};
let debounce;
function inputs() {
  const symbols = ["fire", "wind", "thermo", "drop", "rain", "fog", "layers", "calendar"];
  $("sliders").innerHTML = Object.entries(scenario)
    .map(
      ([k, [name, min, max, step, v]], i) =>
        '<label class="control"><span>' +
        icon(symbols[i]) +
        name +
        '</span><output id="o' +
        k +
        '"></output><input id="' +
        k +
        '" type="range" min="' +
        min +
        '" max="' +
        max +
        '" step="' +
        step +
        '" value="' +
        v +
        '" aria-label="' +
        name +
        '"></label>',
    )
    .join("");
  $("events").innerHTML = Object.entries(flags)
    .map(
      ([k, label]) => "<label>" + label + '<input type="checkbox" role="switch" id="' + k + '"></label>',
    )
    .join("");
}
function simulate() {
  const q = { city_name: $("simCity").value };
  for (const [k, a] of Object.entries(scenario)) {
    let v = (q[k] = +$(k).value);
    fill($(k));
    $("o" + k).value =
      k === "month" ? new Date(2024, v - 1, 1).toLocaleString("en", { month: "long" }) : v + a[5];
  }
  for (const k in flags) q[k] = $(k).checked;
  $("labLabel").textContent = q.city_name + " · " + $("omonth").value;
  updateWind(q);
  pending.simulate?.abort();
  pending.simulate = null;
  clearTimeout(debounce);
  gauge(null, "Calculating…");
  debounce = setTimeout(
    () =>
      request(
        "simulate",
        q,
        (r) =>
          r.is_model_estimate && r.city_name === q.city_name
            ? gauge(r)
            : gauge(null, "Unexpected model response"),
        (e) => gauge(null, e),
      ),
    220,
  );
}
function gauge(r, msg) {
  const pm = r?.predicted_pm25,
    v = pm >= 325.4 ? aqi(pm) : (r?.aqi ?? aqi(pm)),
    i = indexAQ(v),
    m = r?.cv_metrics || {},
    err = r?.uncertainty_mae ?? m.cv_mae_ugm3;
  const pt = (a, r) => {
    const rad = ((140 + a * 0.52) * Math.PI) / 180;
    return [150 + Math.cos(rad) * r, 150 + Math.sin(rad) * r].join(" ");
  };
  const stops = [0, 50, 100, 150, 200, 300, 500];
  let svg = stops
    .slice(0, -1)
    .map(
      (n, j) =>
        '<path d="M' +
        pt(n + 2, 119) +
        "A119 119 0 0 1 " +
        pt(stops[j + 1] - 2, 119) +
        '" stroke="' +
        colors[j] +
        '" stroke-width="11" fill="none"/>',
    )
    .join("");
  for (let n = 0; n <= 500; n += 10)
    svg +=
      '<path d="M' +
      pt(n, 105) +
      "L" +
      pt(n, n % 50 === 0 ? 96 : 101) +
      '" stroke="currentColor" opacity="' +
      (n % 50 === 0 ? 0.88 : 0.38) +
      '" stroke-width="1.3"/>';
  if (i >= 0)
    svg +=
      '<circle cx="150" cy="150" r="119" fill="none" stroke="none"/><circle transform="translate(' +
      pt(Math.min(v, 500), 119) +
      ')" r="8" fill="' +
      colors[i] +
      '" stroke="white" stroke-width="3"/>';
  svg +=
    '<text x="51" y="252">0</text><text x="249" y="252">500</text><text x="150" y="119">US AQI</text><text class="aqiNum" x="150" y="176">' +
    fmt(v, 0) +
    "</text>";
  const title = i === 6 ? categories[6] : (r?.category_name ?? categories[i] ?? "Awaiting model");
  const safe = r?.estimated_safe_hours_pct;
  const range = Math.max(1, +r?.band_high * 1.15 || 0, (+pm || 0) * 1.2);
  const pct = (n) => Math.min(100, Math.max(0, (100 * n) / range));
  $("prediction").innerHTML =
    '<div class="instrument"><div class="dial"><svg viewBox="0 0 300 270">' +
    svg +
    '</svg><div class="verdict"><i style="background:' +
    (colors[i] || "var(--muted)") +
    '"></i>' +
    esc(title) +
    '</div></div><div class="forecastStats"><div><span>Predicted PM₂.₅</span><strong>' +
    fmt(pm) +
    " <small>± " +
    fmt(err) +
    '</small></strong> µg/m³</div><div class="band"><span style="left:' +
    pct(+r?.band_low || 0) +
    "%;width:" +
    Math.max(0, pct(+r?.band_high || 0) - pct(+r?.band_low || 0)) +
    '%"></span>' +
    (num(pm) ? '<i style="left:' + pct(pm) + '%"></i>' : "") +
    "</div><small>MAE band &nbsp; " +
    fmt(r?.band_low) +
    " – " +
    fmt(r?.band_high) +
    '</small><div class="safe"><span>Estimated safe hours</span><strong>' +
    fmt(safe) +
    '%</strong><div class="safeTrack"><i style="width:' +
    Math.max(0, Math.min(100, safe || 0)) +
    '%"></i></div></div></div></div>' +
    '<div class="advice">' +
    icon("protect") +
    "<div><b>Health advisory</b>" +
    (r
      ? "<p>" + esc(r.health_message) + "</p>"
      : msg === "Calculating…"
        ? "<p>" + msg + "</p>"
        : offline("Connect FastAPI for a prediction")) +
    '</div></div><div class="stats"><div>Validation days<b>' +
    fmt(m.n_days, 0) +
    "</b></div><div>CV R²<b>" +
    fmt(m.cv_r2, 3) +
    "</b></div><div>CV MAE · µg/m³<b>" +
    fmt(m.cv_mae_ugm3 ?? err) +
    '</b></div></div><p class="note">Read-only model output. The band shows one mean absolute error on either side of the estimate.</p>';
}
inputs();
$("reset").onclick = () => {
  inputs();
  simulate();
};
$("simulator").oninput = simulate;
$("simCity").onchange = simulate;
let dq = false,
  trail = [];
const provinces = {
  Punjab: ["Lahore", "Faisalabad", "Multan", "Gujranwala", "Rawalpindi"],
  Sindh: ["Hyderabad", "Karachi"],
  Balochistan: ["Quetta"],
  "Khyber Pakhtunkhwa": ["Peshawar"],
  "Islamabad Capital Territory": ["Islamabad"],
  ICT: ["Islamabad"],
  Islamabad: ["Islamabad"],
};
function cube() {
  const q = { station_type: mode === "reference" ? "Reference" : "Low-cost" };
  if ($("year").value) q.year = $("year").value;
  for (const t of trail) q[t.key] = t.id;
  $("crumbs").innerHTML = ["Pakistan", ...trail.map((t) => t.name)]
    .map((t) => "<button>" + esc(t) + "</button>")
    .join(" / ");
  all("#crumbs button").forEach(
    (b, i) =>
      (b.onclick = () => {
        trail = trail.slice(0, i);
        cube();
      }),
  );
  cubeHeader(q);
  $("rows").textContent = "Loading…";
  $("effects").replaceChildren();
  $("eventFilter").hidden = true;
  request(
    "olap",
    q,
    (r) => {
      const def = {
          province: ["province", "province_name"],
          city: ["city_name", "city"],
          station: ["station_name", "station_key"],
        }[r.level],
        keys = [...new Set(r.rows.flatMap(Object.keys))],
        first = def?.find((k) => keys.includes(k));
      const cols = Object.fromEntries(
        (first ? [first, ...keys.filter((k) => k !== first)] : keys).map((k) => [k, pretty(k)]),
      );
      const numericMax = Math.max(1, ...r.rows.map((d) => +d.pm25_avg || 0));
      pageTable(
        "rows",
        r.rows,
        cols,
        first
          ? (row) => {
              const name = row[first],
                key = r.level === "station" ? "station_key" : r.level,
                id = key === "station_key" ? row.station_key : name;
              if (id == null) return;
              trail.push({ key, name, id });
              cube();
            }
          : null,
        {
          ...(first && r.level !== "station" ? { [first]: (d) => placeCell(d[first]) } : {}),
          pm25_avg: (r) => barCell(r.pm25_avg, numericMax),
          completeness_pct: (r) => barCell(r.completeness_pct, 100),
        },
      );
      const allowed = new Set([
        ...(provinces[q.province] || []),
        ...(overview?.cities || []).filter((c) => c.province === q.province).map((c) => c.city_name),
        ...(r.level === "city" ? r.rows.map((c) => c.city_name ?? c.city) : []),
      ]);
      const effects = (r.event_effects || []).filter((e) =>
        q.city ? e.city_name === q.city : !q.province || allowed.has(e.city_name),
      );
      eventTable(effects);
    },
    (e) => {
      $("rows").innerHTML =
        offline(e) +
        '<div class="minor">City directory · Geographic context</div><div class="directory">' +
        cities
          .filter((c) => (q.city ? c === q.city : !q.province || provinces[q.province]?.includes(c)))
          .map((c) => '<button data-city="' + c + '">' + placeCell(c) + icon("right") + "</button>")
          .join("") +
        "</div>";
      all(".directory button").forEach(
        (b) =>
          (b.onclick = () => {
            const name = b.dataset.city;
            window.addEventListener(
              "hashchange",
              () => {
                if (view === "observatory") {
                  focusCity(name);
                  jump("mapPanel");
                }
              },
              { once: true },
            );
            location.hash = "observatory";
          }),
      );
      $("effects").textContent = "Connect FastAPI to compare event days.";
    },
  );
}
function pageTable(id, rows, cols, action, render = {}, size = 8) {
  let offset = 0,
    key,
    dir;
  const el = $(id);
  if (!cols && rows.length)
    cols = Object.fromEntries([...new Set(rows.flatMap(Object.keys))].map((k) => [k, pretty(k)]));
  const draw = () => {
    table(id, rows.slice(offset, offset + size), cols, action, render, (k) => {
      dir = key === k ? -dir : 1;
      key = k;
      offset = 0;
      rows.sort((a, b) =>
        a[k] == null
          ? 1
          : b[k] == null
            ? -1
            : dir *
              (num(a[k]) && num(b[k])
                ? a[k] - b[k]
                : String(a[k]).localeCompare(String(b[k]), "en", { numeric: true })),
      );
      draw();
    });
    if (key) {
      const picker = el.querySelector(".mobileSort select"),
        reverse = el.querySelector(".mobileSort button");
      picker.value = Object.keys(cols || rows[0]).indexOf(key);
      reverse.disabled = false;
      reverse.textContent = dir > 0 ? "↑" : "↓";
      const b = el.querySelectorAll("th button")[Object.keys(cols || rows[0]).indexOf(key)];
      if (b) b.textContent = b.textContent.replace("↕", dir > 0 ? "↑" : "↓");
    }
    if (rows.length > size) {
      el.insertAdjacentHTML(
        "beforeend",
        '<div class="pager"><span>' +
          fmt(offset + 1, 0) +
          "–" +
          fmt(Math.min(offset + size, rows.length), 0) +
          " of " +
          fmt(rows.length, 0) +
          '</span><button aria-label="Previous page" ' +
          (offset === 0 ? "disabled" : "") +
          ">" +
          icon("left") +
          '</button><button aria-label="Next page" ' +
          (offset + size >= rows.length ? "disabled" : "") +
          ">" +
          icon("right") +
          "</button></div>",
      );
      el.querySelectorAll(".pager button").forEach(
        (b, i) =>
          (b.onclick = () => {
            offset += i ? size : -size;
            draw();
          }),
      );
    }
  };
  draw();
}
function cubeHeader(q) {
  $("cubeNote").textContent = calibrated()
    ? "Low-cost raw · Calibration unavailable for OLAP"
    : modes[mode];
  $("eventScope").textContent = q.city || q.province || "Pakistan";
  $("steps").innerHTML = ["Province", "City", "Station", "Hour"]
    .map(
      (n, i) =>
        '<div class="' +
        (i === trail.length ? "now" : i < trail.length ? "done" : "") +
        '">' +
        icon(["layers", "cities", "antenna", "clock"][i]) +
        "<span>" +
        n +
        "</span></div>",
    )
    .join("");
}
function eventTable(rows) {
  const selector = $("eventFilter");
  selector.hidden = !rows.length;
  selector.replaceChildren(new Option("All events", ""));
  [...new Set(rows.map((r) => r.event_type))]
    .filter(Boolean)
    .sort()
    .forEach((label) => selector.add(new Option(label, label)));
  function refresh() {
    const events = rows.filter((r) => !selector.value || r.event_type === selector.value);
    const max = Math.max(1, ...events.map((e) => Math.abs(+e.pct_change || 0)));
    pageTable(
      "effects",
      events,
      {
        city_name: "City",
        event_type: "Event",
        season: "Season",
        pm25_event: "Event µg/m³",
        pm25_baseline: "Baseline µg/m³",
        pct_change: "Change %",
      },
      null,
      {
        pct_change: (r) => {
          if (!num(r.pct_change)) return "—";
          const n = +r.pct_change,
            w = (Math.abs(n) * 50) / max;
          return (
            '<div class="changes"><div class="delta"><i style="background:' +
            (n < 0 ? "#9ba9bf" : "#649bff") +
            ";left:" +
            (n < 0 ? 50 - w : 50) +
            "%;width:" +
            w +
            '%"></i></div><span>' +
            (n > 0 ? "+" : "") +
            fmt(n) +
            "%</span></div>"
          );
        },
      },
      7,
    );
  }
  selector.onchange = refresh;
  refresh();
}
function quality() {
  $("audit").innerHTML =
    '<div class="auditTop"><article class="panel report"><div class="overline">Warehouse audit</div><h2>Rejected rows</h2><div id="rejects">Loading…</div></article><article class="panel report"><div class="overline">All sensor types</div><h2>Station zones</h2><div id="zones"></div></article></div><article class="panel report"><div class="row"><div><div class="overline">Top 100 stations</div><h2>Station completeness</h2></div><input type="search" id="stationSearch" aria-label="Filter station records" placeholder="Find a station or city"></div><div id="stations"></div></article><article class="panel report"><h2>ETL log</h2><div id="log"></div></article>';
  request(
    "quality",
    {},
    (r) => {
      const rejects = r.dq_rejects || [],
        zones = r.zone_breakdown || [],
        total = zones.reduce((n, z) => n + (+z.stations || 0), 0);
      $("rejects").innerHTML =
        rejects
          .map(
            (d) =>
              "<div><b>" +
              esc(d.reason) +
              "</b><strong>" +
              fmt(d.rejected_rows, 0) +
              "</strong><small>Range " +
              fmt(d.min_val, 4) +
              " – " +
              fmt(d.max_val, 4) +
              "</small></div>",
          )
          .join("") || '<p class="note">No rejects returned.</p>';
      let a = 0;
      const keyColors = ["#699fff", "#9eacc4", "#5578ac", "#9bbee0", "#718397"];
      const paths = zones.map((z, i) => {
        const size = (100 * z.stations) / (total || 1),
          color = keyColors[i % 5];
        const result =
          '<circle cx="60" cy="60" r="49" transform="rotate(-90 60 60)" pathLength="100" stroke="' +
          color +
          '" stroke-dasharray="' +
          Math.max(0, size - 0.75) +
          ' 100" stroke-dashoffset="-' +
          a +
          '"/>';
        a += size;
        return result;
      });
      $("zones").innerHTML =
        '<div class="zoneDial"><svg viewBox="0 0 120 120" stroke-width="11" fill="none">' +
        paths.join("") +
        "</svg><b>" +
        fmt(total, 0) +
        "</b></div><div>" +
        zones
          .map(
            (z, i) =>
              '<p><span><i style="background:' +
              keyColors[i % 5] +
              '"></i>' +
              esc(z.zone_type) +
              "</span><b>" +
              fmt(z.stations) +
              "</b></p>",
          )
          .join("") +
        "</div>";
      const filter = $("stationSearch");
      filter.oninput = () => {
        const term = filter.value.trim().toLowerCase();
        const filtered = (r.station_quality_top100 || []).filter((row) =>
          [row.city_name, row.station_name, row.station_type].join(" ").toLowerCase().includes(term),
        );
        pageTable(
          "stations",
          filtered,
          {
            station_name: "Station",
            city_name: "City",
            station_type: "Type",
            zone_type: "Zone",
            hours_present: "Hours",
            interpolated_pct: "Interpolated %",
            completeness_pct: "Complete %",
          },
          (row) =>
            modal(
              row.station_name,
              '<div class="testFacts">' +
                Object.entries(row)
                  .map(([k, v]) => "<div>" + esc(pretty(k)) + "<b>" + esc(value(v, k)) + "</b></div>")
                  .join("") +
                "</div>",
            ),
          { completeness_pct: (r) => barCell(r.completeness_pct, 100) },
        );
      };
      filter.oninput();
      pageTable("log", r.etl_log || []);
    },
    (e) => {
      $("audit").innerHTML =
        '<article class="panel report"><h2>Quality audit</h2>' + offline(e) + "</article>";
    },
  );
}
function explore() {
  if (view === "explorer") placeMode();
  $("audit").hidden = !dq;
  $("cube").hidden = dq;
  $("drill").classList.toggle("active", !dq);
  $("quality").classList.toggle("active", dq);
  dq ? quality() : cube();
}
$("drill").onclick = () => {
  dq = false;
  explore();
};
$("quality").onclick = () => {
  dq = true;
  explore();
};
$("year").onchange = () => {
  trail = [];
  cube();
};
for (let y = 2026; y >= 2021; y--) $("year").add(new Option(y, y));
for (const id of ["simCity", "trendCity"]) {
  cities.forEach((c) => $(id).add(new Option(c, c)));
  $(id).value = "Lahore";
}
// Resolve fragment navigation against the page even when FastAPI uses a static mount.
if (document.querySelector("base"))
  all("nav a, .brand").forEach((link) => (link.href = location.pathname + location.search + link.hash));
function navigate() {
  closeRelief();
  clearCity();
  cancelAnimationFrame(windFrame);
  stop();
  stopReplay();
  clearTimeout(debounce);
  view = Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : "observatory";
  $("mapPanel").classList.remove("full");
  $("metrics").hidden = view !== "observatory";
  $("atlas").hidden = !["trends", "observatory"].includes(view);
  document.body.dataset.view = view;
  setupScene();

  document.body.classList.toggle("home", view === "observatory");
  all("main section").forEach((s) => (s.hidden = s.id !== view));
  all("nav a").forEach((a) => a.classList.toggle("active", a.hash === "#" + view));
  [$("title").textContent, $("subtitle").textContent] = pages[view];
  if (view === "observatory") {
    initMap();
    loadMap();
  }
  if (view === "trends") {
    if (!daily.some(Boolean)) {
      $("replay").disabled = $("frame").disabled = true;
    }
    trends();
  }
  if (view === "simulator") simulate();
  if (view === "explorer") explore();
  window.scrollTo(0, 0);
}
$("mode").onchange = () => {
  const y = scrollY;
  mode = $("mode").value;
  trail = [];
  snapshot = null;
  loadOverview();
  navigate();
  window.scrollTo(0, y);
};
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let chosen = null;
const provincesByCity = Object.fromEntries(
  Object.entries(provinces)
    .slice(0, 5)
    .flatMap(([p, list]) => list.map((c) => [c, p])),
);
function clearCity() {
  chosen = null;
  updateCities();
  $("goCity").value = "";
  $("profile").hidden = true;
}
function resetCity() {
  clearCity();
  map.stop();
  fit();
}
function focusCity(name) {
  chosen = name;
  updateCities();
  $("goCity").value = name;
  map.closePopup();
  map.stop();
  const center = names[name].slice(0, 2);
  if (reduceMotion.matches) map.setView(center, 7.2, { animate: false });
  else map.flyTo(center, 7.2, { duration: 1.05, easeLinearity: 0.28 });
  renderCity();
}
function renderCity() {
  if (!chosen) return;
  const r = snapshot?.cities?.find((c) => c.city_name === chosen),
    [lat, lon] = names[chosen];
  const body = r
    ? "<p>" +
      esc(modes[mode]) +
      "</p><strong>PM₂.₅ " +
      fmt(r.display_pm25) +
      " µg/m³</strong>" +
      (calibrated() ? "<p>Model Estimate · " + modelStats(chosen) + "</p>" : "") +
      "<p>" +
      fmt(r.temperature) +
      " °C · " +
      fmt(r.humidity) +
      "% RH · " +
      fmt(r.wind_speed) +
      " m/s</p>"
    : "<p>No hourly observations loaded</p>";
  $("profile").innerHTML =
    '<div class="row"><h2>' +
    chosen +
    (pooled(chosen) ? "*" : "") +
    '</h2><button id="closeCity" class="bare" aria-label="Close city">' +
    icon("close") +
    "</button></div><p>" +
    esc(provincesByCity[chosen]) +
    " · " +
    lat.toFixed(2) +
    "° N " +
    lon.toFixed(2) +
    "° E</p>" +
    body +
    '<button class="link" id="cityHistory">' +
    icon("trend") +
    " View trends</button>";
  $("profile").hidden = false;
  $("closeCity").onclick = resetCity;
  $("cityHistory").onclick = () => {
    $("trendCity").value = chosen;
    location.hash = "trends";
  };
}
// Terrain Tiles elevation grid in Web Mercator. Project vertical slices back to front,
// with an oblique camera and lighting calculated from the selected day and PKT hour.
let relief,
  reliefFrame,
  sunPlaying = false,
  tilt = 0,
  daylight = 12,
  opening = 0;
async function raster(url, width, height) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}
async function buildRelief() {
  const w = 1547,
    h = 910;
  const [raw, texture] = await Promise.all([
    raster("assets/elevation.png", w, h),
    raster("assets/relief.webp", w, h),
  ]);
  const z = Float32Array.from({ length: w * h }, (_, i) => 9000 * (raw[i * 4] / 255) ** 2);
  const nx = new Float32Array(w * h),
    ny = new Float32Array(w * h),
    nz = new Float32Array(w * h);
  for (let i = w + 1; i < z.length - w - 1; i++) {
    const a = (z[i - 1] - z[i + 1]) / 1950,
      b = (z[i + w] - z[i - w]) / 1950,
      r = 1 / Math.hypot(a, b, 1);
    nx[i] = a * r;
    ny[i] = b * r;
    nz[i] = r;
  }
  return { w, h, z, texture, nx, ny, nz };
}
const merc = (lat) => (180 / Math.PI) * Math.asinh(Math.tan((lat * Math.PI) / 180));
function paintTerrain() {
  if (!relief || $("landscape").hidden) return;
  const { w, h, z, texture, nx, ny, nz } = relief,
    c = $("surface"),
    ctx = c.getContext("2d");
  const ratio = Math.min(1.6, 1440 / c.clientWidth, 850 / c.clientHeight);
  const W = Math.round(c.clientWidth * ratio),
    H = Math.round(c.clientHeight * ratio);
  if (!W || !H) return;
  if (W !== c.width || H !== c.height) {
    c.width = W;
    c.height = H;
  }
  const out = ctx.createImageData(W, H),
    px = out.data;
  const pitch = tilt * Math.min(1, (W / H) * 0.69),
    cos = Math.cos(pitch),
    sin = Math.sin(pitch),
    scale = Math.max(W / 44, H / (18.6 * cos));
  const mid = merc(30.8),
    sx = (scale * 47.8125) / w,
    sy = cos * sx;
  const horizon = H * 0.48 - (45 - mid) * scale * cos;
  const startX = W / 2 - ((W / H < 1.45 ? 70.85 : 69.5) - 45) * scale;
  const exaggeration = (sin * scale) / 4600;
  const rad = Math.PI / 180;
  const date = new Date($("day").value + "T12:00:00Z");
  const day = (+date - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000;
  const dec = 23.44 * rad * Math.sin((2 * Math.PI * (day - 81)) / 365.25),
    ha = rad * (15 * (daylight - 12) - 5.5),
    latitude = 30 * rad;
  const dx = -Math.cos(dec) * Math.sin(ha),
    dy = Math.cos(latitude) * Math.sin(dec) - Math.sin(latitude) * Math.cos(dec) * Math.cos(ha),
    dz = Math.sin(latitude) * Math.sin(dec) + Math.cos(latitude) * Math.cos(dec) * Math.cos(ha);
  const sun = Math.max(0, Math.min(1, (dz + 0.1) * 4.5));
  const amber = sun * Math.max(0, 1 - dz * 2.4);
  for (let x = 0; x < W; x++) {
    const u = Math.max(0, Math.min(w - 1, Math.floor((x - startX) / sx)));
    let ceiling = H;
    for (let y = h - 1; y >= 0 && ceiling > 0; y--) {
      const i = y * w + u,
        top = Math.max(0, Math.floor(horizon + y * sy - z[i] * exaggeration));
      if (top >= ceiling) continue;
      const light = Math.max(0, nx[i] * dx + ny[i] * dy + nz[i] * dz);
      const lum = 0.2 + sun * (0.47 + 0.43 * light) + 0.08 * (1 - y / h);
      const R = texture[4 * i] * (lum + 0.21 * amber) - 18 * (1 - sun);
      const G = texture[4 * i + 1] * (lum + 0.024 * amber);
      const B = texture[4 * i + 2] * (lum - 0.16 * amber) + 24 * (1 - sun);
      for (let l = top; l < ceiling; l++) {
        const n = (l * W + x) * 4;
        px[n] = R;
        px[n + 1] = G;
        px[n + 2] = B;
        px[n + 3] = 255;
      }
      ceiling = top;
    }
  }
  ctx.putImageData(out, 0, 0);
  const layer = $("terrainNames");
  for (const el of layer.children) {
    const [lat, lon] = names[el.dataset.city];
    const u = ((lon - 45) * w) / 47.8125,
      v = ((45 - merc(lat)) * h) / 28.125;
    el.style.left = ((startX + u * sx) / W) * 100 + "%";
    el.style.top =
      ((horizon + v * sy - z[Math.round(v) * w + Math.round(u)] * exaggeration) / H) * 100 + "%";
  }
  layer.classList.toggle("night", sun < 0.44);
  const minute = Math.round(daylight * 60);
  $("sunTime").value = pad(Math.floor(minute / 60)) + ":" + pad(minute % 60) + " PKT";
  $("sunHour").value = daylight;
  fill($("sunHour"));
}
function sunButton() {
  $("sunPlay").innerHTML = icon(sunPlaying ? "pause" : "play") + (sunPlaying ? "Pause" : "Daylight");
}
let lastTick = 0;
function runSun(t) {
  if (!sunPlaying || $("landscape").hidden) return;
  if (t - lastTick > 48) {
    daylight += Math.min(0.15, (t - lastTick) / 1000) * 0.95;
    lastTick = t;
    if (daylight >= 20) {
      daylight = 20;
      sunPlaying = false;
      sunButton();
    }
    paintTerrain();
  }
  if (sunPlaying) reliefFrame = requestAnimationFrame(runSun);
}
function closeRelief() {
  opening++;
  cancelAnimationFrame(reliefFrame);
  sunPlaying = false;
  $("landscape").hidden = true;
  $("mapPanel").classList.remove("inRelief");
}
$("flat").onclick = () => {
  closeRelief();
  $("terrain").focus();
};
$("sunHour").oninput = () => {
  cancelAnimationFrame(reliefFrame);
  sunPlaying = false;
  tilt = 0.86;
  daylight = +$("sunHour").value;
  sunButton();
  paintTerrain();
};
$("sunPlay").onclick = () => {
  cancelAnimationFrame(reliefFrame);
  tilt = 0.86;
  sunPlaying = !sunPlaying;
  sunButton();
  if (sunPlaying) {
    if (daylight >= 19.99 || Math.abs(daylight - 12) < 0.01) daylight = 5;
    lastTick = performance.now();
    reliefFrame = requestAnimationFrame(runSun);
  }
};
$("terrain").onclick = async () => {
  stop();
  clearCity();
  map.stop();
  map.closePopup();
  const token = ++opening;
  $("terrain").disabled = true;
  try {
    relief ??= await buildRelief();
  } catch {
    modal(
      "Terrain unavailable",
      "<p>Could not load the elevation grid. The 2D map is still available.</p>",
    );
    return;
  } finally {
    $("terrain").disabled = false;
  }
  if (token !== opening) return;
  $("mapPanel").classList.add("inRelief");
  $("landscape").hidden = false;
  $("terrainNames").innerHTML = cities
    .map(
      (name) =>
        '<div data-city="' +
        name +
        '" class="place ' +
        names[name][2] +
        '"><b></b><span>' +
        name +
        "</span></div>",
    )
    .join("");
  $("sunNote").textContent =
    $("dayLabel").textContent + " · Approximate sunlight · Relief exaggerated · Terrain Tiles";
  $("flat").focus({ preventScroll: true });
  daylight = +$("hour").value;
  if (daylight < 5 || daylight > 20) daylight = 12;
  sunButton();
  const start = performance.now();
  function raise(now) {
    const k = reduceMotion.matches ? 1 : Math.min(1, (now - start) / 1150);
    tilt = 0.86 * (1 - (1 - k) ** 3);
    paintTerrain();
    if (k < 1) reliefFrame = requestAnimationFrame(raise);
  }
  reliefFrame = requestAnimationFrame(raise);
};
new ResizeObserver(paintTerrain).observe($("surface"));
const modeControl = document.querySelector(".mode"),
  modeHome = document.querySelector(".intro");
const jump = (id) =>
  $(id).scrollIntoView({ behavior: reduceMotion.matches ? "instant" : "smooth", block: "start" });
$("toReplay").onclick = () => jump("replayPanel");
$("toForecast").onclick = () => jump("forecast");
$("toArchive").onclick = () => (location.hash = "trends");
function placeMode() {
  (view === "observatory"
    ? modeHome
    : view === "explorer" && !dq
      ? $("cubeFilters")
      : $("footMode")
  ).append(modeControl);
}
function setupScene() {
  placeMode();
  cancelAnimationFrame(stackFrame);
  const sim = view === "simulator";
  $("chapter").hidden = !sim && view !== "explorer";
  $("pageTitle").textContent = sim ? "Smog Simulator" : "Data Explorer";
  $("kicker").textContent = sim ? "Policy lab · What if" : "Pakistan · Data warehouse";
  $("pageDeck").textContent = sim
    ? "Change weather and policy inputs to estimate PM₂.₅ and its effect on outdoor conditions."
    : "Follow the readings from province to station and hour, or inspect the quality of the underlying records.";
  if (view === "explorer") startStack();
}
function barCell(v, max) {
  return num(v)
    ? '<div class="barCell"><i style="--ratio:' +
        Math.max(0, Math.min(100, (+v * 100) / max)) +
        '%"></i><b>' +
        fmt(v, 2) +
        "</b></div>"
    : "—";
}
function updateCities() {
  const entries = cities.map((name) => ({
    name,
    n: snapshot?.cities?.find((c) => c.city_name === name)?.display_pm25,
  }));
  entries.sort((a, b) => (num(b.n) ? +b.n : -1) - (num(a.n) ? +a.n : -1));
  const visible = entries.some((a) => num(a.n));
  $("hourly").innerHTML =
    '<div class="row"><h3>' +
    (visible ? "Hourly PM₂.₅" : "City locations") +
    "</h3><small>" +
    (visible ? "µg/m³" : "Pakistan") +
    '</small></div><div class="cityButtons">' +
    entries
      .map(({ name, n }) => {
        const col = num(n) ? colors[indexAQ(aqi(n))] : null;
        return (
          '<button data-name="' +
          name +
          '" aria-pressed="' +
          (name === chosen) +
          '"><i style="background:' +
          (col || "var(--line)") +
          '"></i><span>' +
          name +
          (pooled(name) ? "*" : "") +
          "</span><b>" +
          (visible ? fmt(n) : names[name][0].toFixed(2) + "° N") +
          "</b>" +
          icon("right") +
          "</button>"
        );
      })
      .join("") +
    '</div><p class="note">' +
    (visible ? "Hourly AQI colours · " + esc(modes[mode]) : "Choose a city to focus the map.") +
    "</p>";
  all("#hourly button").forEach(
    (b) =>
      (b.onclick = () => {
        focusCity(b.dataset.name);
        if (innerWidth < 1000) jump("mapPanel");
      }),
  );
}
function renderEpisodes(data) {
  const box = $("episodes");
  if (!data?.length) {
    box.innerHTML = '<p class="note">No episodes loaded for this sensor mode.</p>';
    return;
  }
  box.innerHTML =
    '<div class="episodesGrid">' +
    data
      .map(
        (r, i) =>
          '<button class="episodeItem">' +
          episodeMap(r.city_name) +
          '<div class="row"><span>' +
          icon("pin") +
          esc(r.city_name) +
          (pooled(r.city_name) ? "*" : "") +
          "</span>" +
          icon("right") +
          "</div><strong>" +
          fmt(r.avg_pm25) +
          " <small>µg/m³</small></strong><span>" +
          esc(r.start_date) +
          " – " +
          esc(r.end_date) +
          "</span><b>" +
          fmt(r.days, 0) +
          " days</b></button>",
      )
      .join("") +
    "</div>";
  box.querySelectorAll("button").forEach(
    (b, i) =>
      (b.onclick = () => {
        const r = data[i];
        if (!names[r.city_name]) return;
        closeRelief();
        $("day").value = String(r.start_date).slice(0, 10);
        $("day").onchange();
        focusCity(r.city_name);
        jump("mapPanel");
      }),
  );
}
const rng = (i) => Math.abs(Math.sin(i * 546.765 + 21) * 1134) % 1;
function surface(el) {
  const w = el.clientWidth,
    h = el.clientHeight,
    d = Math.min(devicePixelRatio || 1, 2, 2600 / w);
  if (w < 1 || h < 1) return null;
  if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) {
    el.width = Math.round(w * d);
    el.height = Math.round(h * d);
  }
  const g = el.getContext("2d");
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  return { w, h, g, d };
}
function glow(g, x, y, r, col) {
  let grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, col);
  grad.addColorStop(1, "transparent");
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function stars(g, w, h, count) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = "rgba(207,225,255," + (0.15 + 0.61 * rng(i + 400)) + ")";
    g.beginPath();
    g.arc(rng(i) * w, rng(i + 946) * h, 0.24 + rng(i + 230) ** 4 * 0.86, 0, 7);
    g.fill();
  }
}
// Draw the skyline once per size. Perspective layers keep the foreground sharp in haze.
let windFrame,
  windPaused = reduceMotion.matches,
  windInputs,
  dist = 0,
  stamp = 0,
  fall = 0,
  nightCity;
const windCanvas = $("windScene");
function skyline(w, h, d) {
  const c = document.createElement("canvas");
  c.width = Math.round(w * d);
  c.height = Math.round(h * d);
  const g = c.getContext("2d");
  g.scale(d, d);
  const mobile = w < 760,
    base = h * 0.83,
    s = Math.min(h / 310, w / 850),
    mid = w * (mobile ? 0.52 : 0.746);
  const sky = g.createLinearGradient(0, 0, 0, h);
  ["#060d1c", "#10233e", "#294763", "#887569", "#182739"].forEach((color, i) =>
    sky.addColorStop([0, 0.37, 0.59, 0.775, 1][i], color),
  );
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  stars(g, w, h * 0.53, 500);
  const mx = mid + 154 * s,
    my = base - 176 * s;
  glow(g, mx, my, 110 * s, "#b3d8ff5e");
  g.fillStyle = "#dceafa";
  g.beginPath();
  g.arc(mx, my, 20 * s, 0, 7);
  g.fill();
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(0, h);
    for (let j = 0; j <= w + 6; j += 4) {
      let y =
        h * (mobile ? 0.74 : 0.625) +
        i * 11 +
        (Math.sin(j * 0.013 + i) * 11 +
          Math.cos(j * 0.046) * 2 +
          Math.sin(j * 0.006 + i) * 15 +
          rng(j) * 3) *
          s;
      g.lineTo(j, y);
    }
    g.lineTo(w, h);
    g.fillStyle = ["#3342578c", "#344054bf", "#29384ce6"][i];
    g.fill();
  }
  const rect = (x, y, W, H, f) => {
    g.fillStyle = f;
    g.fillRect(x, y, W, H);
  };
  for (let j = 0; j < 4; j++) {
    let k = 358 * j;
    for (let x = 0; x < w; ) {
      const width = (6 + rng(k + 12) * 19) * (1 + j * 0.14),
        height = (15 + rng(k) ** 4 * 62 + 5 * j) * s;
      const bottom = base + (j * 12 - 7) * s,
        top = bottom - height;
      const f = ["#3d475a", "#2a384d", "#192b40", "#0d1e31"][j];
      rect(x, top, width, h - top, f);
      rect(x + width * 0.1, top - 4, width * 0.63, 5, f);
      rect(x + width * 0.7, top, width * 0.3, height, "#07182a40");
      if (k % 5 === 0) {
        rect(x + 2, top - 12, 1, 10, f);
        rect(x + 2, top - 12, 1, 1, "#e59a6f");
      }
      for (let y = top + 4; y < bottom; y += 4)
        for (let z = x + 2; z < x + width - 1; z += 4)
          if (rng(y + z) > 0.55) rect(z, y, 1.6, 1.15, rng(z + y * j) > 0.3 ? "#ffdfad99" : "#a3d6ff70");
      x += width + 0.3;
      k++;
    }
  }
  g.save();
  g.translate(mid, base);
  g.scale(s, s);
  // Architectural silhouettes in the style of the walled city of Lahore.
  function spire(x, y, rise, width) {
    const top = y - rise;
    rect(x - width / 2, top, width, rise, "#101c2b");
    rect(x - width * 0.43, top, width * 0.11, rise, "#aa8865");
    for (const n of [0.06, 0.29, 0.52, 0.74]) {
      const z = top + rise * n;
      rect(x - width * 0.81, z, width * 1.62, 4, "#0c192a");
      rect(x - width * 0.83, z, width * 1.66, 1, "#e4b17c");
      for (let a = -2; a <= 2; a++) rect(x + a * width * 0.19, z + 7, 1, rise * 0.13, "#9d795aab");
    }
    g.fillStyle = "#111f30";
    g.beginPath();
    g.arc(x, top, width * 0.64, Math.PI, Math.PI * 2);
    g.fill();
    rect(x - 0.5, top - width * 1.4, 1, width * 1.5, "#1b2431");
  }
  function dome(x, y, r) {
    g.save();
    g.translate(x, y);
    g.scale(r, r);
    g.fillStyle = "#172332";
    const path = new Path2D("M-1 0C-1.36 -1 .02 -1.13 0 -1.65C.02 -1.13 1.36 -1 1 0Z");
    g.fill(path);
    g.strokeStyle = "#d6ad7b";
    g.lineWidth = 0.018;
    g.stroke(path);
    for (let n = -3; n < 4; n++) {
      g.beginPath();
      g.moveTo(n * 0.29, 0);
      g.bezierCurveTo(n * 0.4, -0.84, 0, -1.33, 0, -1.65);
      g.strokeStyle = "#91786285";
      g.stroke();
    }
    g.restore();
    rect(x - 0.55, y - r * 1.95, 1.1, r * 0.43, "#dfbc8a");
  }
  rect(-215, -45, 260, 78, "#101c2c");
  for (const [x, r] of [
    [-147, 23],
    [-32, 23],
    [-89, 34],
  ]) {
    rect(x - r, -60, 2 * r, 18, "#152131");
    dome(x, -60, r);
    rect(x - r - 1, -60, 2 * r + 2, 2, "#947354");
  }
  for (let j = 0; j < 14; j++) {
    const x = j * 16 - 198;
    rect(x, -32, 8, 32, "#957756");
    rect(x + 1, -31, 6, 31, "#182230");
    g.fillStyle = "#c59866";
    g.beginPath();
    g.arc(x + 4, -31, 4, Math.PI, 2 * Math.PI);
    g.fill();
  }
  for (const x of [-211, 42]) spire(x, 18, 145, 10);
  // Fluted tower with lantern and observation decks.
  g.translate(114, 10);
  const tower = new Path2D("M-36 0Q-10 -22 -6 -153L6 -153Q10 -22 36 0Z");
  g.fillStyle = "#192535";
  g.fill(tower);
  g.strokeStyle = "#baa485";
  g.lineWidth = 1.4;
  g.stroke(tower);
  for (let k = -4; k <= 4; k++) {
    g.beginPath();
    g.moveTo(k * 7, -5);
    g.quadraticCurveTo(k * 2, -36, k * 1.18, -153);
    g.strokeStyle = k % 2 ? "#dab483" : "#837d73";
    g.stroke();
  }
  rect(-4, -183, 8, 33, "#263142");
  rect(-2, -196, 4, 17, "#172737");
  rect(-0.6, -218, 1.2, 25, "#cab69c");
  for (const level of [-180, -169, -154, -145, -29, -12]) {
    let a = level < -160 ? 8 : level < -100 ? 13 : level < -20 ? 24 : 35;
    rect(-a, level, a * 2, 5, "#101b2c");
    rect(-a, level, a * 2, 1.5, "#ebc586");
  }
  glow(g, 0, -217, 7, "#ffbb84");
  rect(-1, -218, 2, 2, "#ffe0b8");
  g.restore();
  for (let i = 0; i < 1000; i++) {
    const x = w * rng(i + 331),
      y = base + (rng(i) * 0.7 - 0.1) * (h - base);
    if (i < 45) glow(g, x, y, 8, "#eda8545c");
    rect(x, y, 0.6 + 1.6 * rng(i), 1, rng(100 + i) > 0.27 ? "#f4bf85ba" : "#c3ddffbd");
  }
  const fade = g.createLinearGradient(0, h * 0.8, 0, h);
  fade.addColorStop(0, "transparent");
  fade.addColorStop(1, "#080d16");
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
  return c;
}
function updateWind(q) {
  windInputs = q;
  $("windValue").textContent = "Illustration  ·  " + q.avg_wind + " m/s";
  motionIcon("windPlay", windPaused);
  cancelAnimationFrame(windFrame);
  stamp = performance.now();
  windFrame = requestAnimationFrame(windDraw);
}
function motionIcon(id, paused) {
  $(id).innerHTML = icon(paused ? "play" : "pause");
  $(id).setAttribute("aria-label", paused ? "Play animation" : "Pause animation");
}
$("windPlay").onclick = () => {
  windPaused = !windPaused;
  updateWind(windInputs);
};
function windDraw(now) {
  if (view !== "simulator") return;
  const ctx = surface(windCanvas);
  if (!ctx) return;
  const { w, h, g, d } = ctx,
    { avg_wind: speed, foggy_hours: fog, rain_mm: rain, avg_humidity: humidity } = windInputs;
  if (!nightCity || nightCity.width !== windCanvas.width || nightCity.height !== windCanvas.height)
    nightCity = skyline(w, h, d);
  g.drawImage(nightCity, 0, 0, w, h);
  const dt = windPaused ? 0 : Math.min(65, now - stamp);
  stamp = now;
  dist += dt * speed * 0.026;
  fall += dt * 0.33;
  const opacity = Math.min(0.72, fog / 38 + humidity / 1200 + rain / 800);
  const mist = g.createLinearGradient(0, h * 0.22, 0, h);
  mist.addColorStop(0, "transparent");
  mist.addColorStop(0.66, "rgba(171,184,198," + opacity + ")");
  mist.addColorStop(1, "transparent");
  g.fillStyle = mist;
  g.fillRect(0, 0, w, h);
  g.lineCap = "round";
  const minY = w < 760 ? h * 0.63 : 32;
  if (speed > 0)
    for (let i = 0; i < 125; i++) {
      const x = ((rng(i + 100) * (w + 130) + dist * (0.65 + rng(i) * 0.8)) % (w + 130)) - 110,
        y = minY + rng(i + 15) * (h * 0.85 - minY);
      g.lineWidth = 0.6 + rng(i + 77) * 0.75;
      const trail = g.createLinearGradient(x, y, x + 70, y);
      trail.addColorStop(0, "transparent");
      trail.addColorStop(1, "rgba(195,221,255," + (0.18 + rng(i) * 0.46) + ")");
      g.strokeStyle = trail;
      g.beginPath();
      for (let u = 0; u < 25; u++) {
        const xx = x + u * (1.1 + rng(i) * 2);
        g.lineTo(xx, y + 6 * Math.sin(xx * 0.012 + i) - 26 * Math.exp(-(((xx - w * 0.815) / 83) ** 2)));
      }
      g.stroke();
    }
  g.strokeStyle = "#aec5e66b";
  g.lineWidth = 1;
  for (let i = 0; i < Math.min(600, rain * 9); i++) {
    const y = (rng(i + 71) * h + fall) % (h + 16),
      x = rng(i + 43) * w + (y * speed) / 48;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + speed / 4, y + 12);
    g.stroke();
  }
  if (!windPaused && (speed || rain)) windFrame = requestAnimationFrame(windDraw);
}
new ResizeObserver(() => {
  if (windInputs && view === "simulator") updateWind(windInputs);
}).observe(windCanvas);
// Project geographic layers into an animated oblique view of the warehouse.
const pk = [
  [75.981, 36.445],
  [76.014, 36.23],
  [75.922, 36.032],
  [76.09, 35.978],
  [76.166, 35.806],
  [76.555, 35.898],
  [76.571, 35.751],
  [76.777, 35.646],
  [77.049, 35.11],
  [77.013, 34.986],
  [76.758, 34.915],
  [76.64, 34.741],
  [76.023, 34.677],
  [75.777, 34.504],
  [74.286, 34.769],
  [73.919, 34.643],
  [73.78, 34.396],
  [73.991, 34.219],
  [73.916, 34.028],
  [74.272, 33.962],
  [73.966, 33.735],
  [74.158, 33.494],
  [74.002, 33.178],
  [74.311, 32.994],
  [74.346, 32.767],
  [74.574, 32.753],
  [74.685, 32.831],
  [74.63, 32.588],
  [74.689, 32.471],
  [75.024, 32.466],
  [75.359, 32.262],
  [75.295, 32.149],
  [74.829, 32.025],
  [74.541, 31.811],
  [74.489, 31.711],
  [74.617, 31.459],
  [74.506, 31.175],
  [74.659, 31.084],
  [74.319, 30.893],
  [73.852, 30.373],
  [73.944, 30.188],
  [73.37, 29.927],
  [72.93, 29.048],
  [72.355, 28.767],
  [72.15, 28.354],
  [71.908, 28.136],
  [71.874, 27.96],
  [70.832, 27.701],
  [70.71, 27.741],
  [70.535, 28.016],
  [70.342, 28.011],
  [69.534, 27.126],
  [69.504, 26.735],
  [70.158, 26.53],
  [70.065, 25.98],
  [70.249, 25.708],
  [70.654, 25.674],
  [70.654, 25.397],
  [71.064, 24.683],
  [70.955, 24.585],
  [71.073, 24.402],
  [70.755, 24.231],
  [70.585, 24.258],
  [70.521, 24.425],
  [70.11, 24.305],
  [69.972, 24.165],
  [68.904, 24.321],
  [68.839, 24.236],
  [68.747, 24.331],
  [68.724, 23.965],
  [68.33, 23.967],
  [68.183, 23.842],
  [68.157, 23.905],
  [68.149, 23.695],
  [68.063, 23.723],
  [68.102, 23.816],
  [68.014, 23.939],
  [68.014, 23.769],
  [67.855, 23.912],
  [67.832, 23.81],
  [67.638, 23.802],
  [67.65, 23.933],
  [67.615, 23.85],
  [67.479, 23.892],
  [67.533, 24.07],
  [67.354, 24.071],
  [67.3, 24.186],
  [67.286, 24.33],
  [67.362, 24.344],
  [67.272, 24.369],
  [67.184, 24.59],
  [67.253, 24.59],
  [67.15, 24.635],
  [67.256, 24.748],
  [66.654, 24.839],
  [66.737, 25.181],
  [66.375, 25.626],
  [66.094, 25.475],
  [66.336, 25.553],
  [66.492, 25.481],
  [66.498, 25.399],
  [66.252, 25.473],
  [65.652, 25.344],
  [64.744, 25.324],
  [64.655, 25.166],
  [64.565, 25.27],
  [64.094, 25.336],
  [64.155, 25.447],
  [64.045, 25.45],
  [63.977, 25.413],
  [64.06, 25.345],
  [63.573, 25.365],
  [63.469, 25.289],
  [63.5, 25.194],
  [62.527, 25.264],
  [62.343, 25.155],
  [62.381, 25.088],
  [62.145, 25.218],
  [62.059, 25.162],
  [62.097, 25.107],
  [61.73, 25.022],
  [61.783, 25.188],
  [61.588, 25.202],
  [61.66, 25.769],
  [61.755, 25.82],
  [61.833, 26.225],
  [62.265, 26.361],
  [62.292, 26.501],
  [62.418, 26.562],
  [63.141, 26.625],
  [63.262, 26.872],
  [63.231, 27.066],
  [63.32, 27.117],
  [63.177, 27.258],
  [62.742, 27.267],
  [62.815, 27.495],
  [62.762, 28.246],
  [62.576, 28.229],
  [62.363, 28.419],
  [61.893, 28.543],
  [61.567, 28.871],
  [61.337, 29.374],
  [60.844, 29.858],
  [62.478, 29.408],
  [63.569, 29.497],
  [64.086, 29.387],
  [64.478, 29.57],
  [65.036, 29.54],
  [66.196, 29.835],
  [66.341, 29.957],
  [66.219, 30.058],
  [66.366, 30.923],
  [66.55, 30.977],
  [66.697, 31.196],
  [66.943, 31.315],
  [67.346, 31.208],
  [67.765, 31.334],
  [67.569, 31.53],
  [67.966, 31.638],
  [68.139, 31.825],
  [68.498, 31.725],
  [68.55, 31.754],
  [68.419, 31.783],
  [68.676, 31.775],
  [68.804, 31.603],
  [69.04, 31.673],
  [69.299, 31.938],
  [69.233, 32.463],
  [69.426, 32.655],
  [69.376, 32.772],
  [69.477, 32.857],
  [69.488, 33.028],
  [69.995, 33.127],
  [70.294, 33.319],
  [70.118, 33.717],
  [69.958, 33.753],
  [69.847, 33.927],
  [69.873, 34.017],
  [70.522, 33.939],
  [71.063, 34.054],
  [71.122, 34.357],
  [70.957, 34.532],
  [71.066, 34.558],
  [71.081, 34.673],
  [71.47, 34.95],
  [71.638, 35.19],
  [71.53, 35.301],
  [71.622, 35.43],
  [71.464, 35.795],
  [71.166, 36.046],
  [71.558, 36.328],
  [71.61, 36.458],
  [71.783, 36.397],
  [71.773, 36.48],
  [72.17, 36.711],
  [72.565, 36.821],
  [73.64, 36.897],
  [74.035, 36.816],
  [74.662, 37.054],
  [74.872, 36.907],
  [75.1, 36.994],
  [75.351, 36.916],
  [75.432, 36.723],
  [75.729, 36.723],
  [75.981, 36.445],
];
const terrainSheet = new Image(),
  stack = $("schemaScene");
let stackTiles,
  stackFrame,
  stackPaused = reduceMotion.matches,
  stackTime = 0,
  stackStamp;
function sheet(level) {
  const c = document.createElement("canvas"),
    N = 700;
  c.width = c.height = N;
  const g = c.getContext("2d"),
    project = (lon, lat) => [(lon - 59) * 35, (41.4 - merc(lat)) * 35];
  const grad = g.createLinearGradient(0, 0, N, N);
  grad.addColorStop(0, "#214782");
  grad.addColorStop(1, "#081a38");
  g.fillStyle = grad;
  g.fillRect(0, 0, N, N);
  if (level === 2 && terrainSheet.naturalWidth) {
    const dx = terrainSheet.naturalWidth / 47.8125,
      dy = terrainSheet.naturalHeight / 28.125;
    g.save();
    g.filter = "invert(1) grayscale(1) sepia(.7) hue-rotate(167deg) saturate(2.1) brightness(1.95)";
    g.drawImage(terrainSheet, 14 * dx, 3.6 * dy, dx * 20, dy * 20, 0, 0, N, N);
    g.restore();
    g.fillStyle = "#1656a139";
    g.fillRect(0, 0, N, N);
  }
  for (let i = 0; i <= N; i += 35) {
    g.fillStyle = level === 2 ? "#bddfff3a" : "#699cf066";
    g.fillRect(i, 0, 1, N);
    g.fillRect(0, i, N, 1);
    if (!level) for (let j = 0; j <= N; j += 35) g.fillRect(i - 3, j - 3, 6, 6);
  }
  g.beginPath();
  pk.forEach((p) => g.lineTo(...project(...p)));
  g.closePath();
  g.strokeStyle = "#8ecaff";
  g.lineWidth = 3;
  g.fillStyle = "#498eff30";
  g.fill();
  g.stroke();
  for (const [lat, lon] of Object.values(names)) {
    const [x, y] = project(lon, lat);
    g.beginPath();
    g.arc(x, y, 13, 0, 7);
    g.fillStyle = "#367fff";
    g.fill();
    g.strokeStyle = "#b6e4ff";
    g.stroke();
    g.beginPath();
    g.arc(x, y, 6, 0, 7);
    g.fillStyle = "#ffffff";
    g.fill();
  }
  g.strokeStyle = "#96cdff";
  g.lineWidth = 4;
  g.strokeRect(1, 1, N - 2, N - 2);
  return c;
}
function startStack() {
  cancelAnimationFrame(stackFrame);
  stackStamp = performance.now();
  motionIcon("stackPlay", stackPaused);
  stackFrame = requestAnimationFrame(drawStack);
}
function drawStack(now) {
  if (view !== "explorer") return;
  const s = surface(stack);
  if (!s) return;
  const { w, h, g } = s,
    mobile = w < 760;
  if (!stackPaused) stackTime += Math.min(50, now - stackStamp) / 1000;
  stackStamp = now;
  const t = stackTime,
    a = 0.68 + 0.14 * Math.sin(t * 0.38),
    size = Math.min(h * 1.08, w * (mobile ? 0.55 : 0.335)),
    dx = Math.cos(a) * size,
    dy = Math.sin(a) * size,
    x = w * (mobile ? 0.5 : 0.744),
    y = h * (mobile ? 0.746 : 0.51) + Math.sin(t) * 4,
    gap = size * (0.157 + 0.016 * Math.cos(t)),
    q = 0.355;
  glow(g, x, y, size * 1.25, "#154383bb");
  stars(g, w, h, 280);
  stackTiles ??= [0, 1, 2].map(sheet);
  g.save();
  g.translate(x, y + gap);
  g.transform(dx, dy * q, -dy, dx * q, 0, 0);
  g.fillStyle = "#598de631";
  for (let i = -16; i <= 16; i++) {
    g.fillRect(i / 10, -2, 0.0016, 4);
    g.fillRect(-2, i / 10, 4, 0.002);
  }
  g.restore();
  for (let i = 0; i < 3; i++) {
    const Y = y + (1 - i) * gap;
    g.save();
    g.translate(x, Y);
    g.transform(dx, dy * q, -dy, dx * q, 0, 0);
    g.globalAlpha = 0.64 + 0.18 * i;
    g.fillStyle = "#2870cf";
    g.fillRect(-0.5 + 0.018 * Math.sin(a), -0.5 + 0.018 * Math.cos(a), 1, 1);
    g.drawImage(stackTiles[i], -0.5, -0.5, 1, 1);
    g.restore();
    if (!i)
      for (const k of [-1, 1]) {
        const l = x + (k * (dx + dy)) / 2,
          b = Y + (k * (dy - dx) * q) / 2;
        g.setLineDash([3, 4]);
        g.strokeStyle = "#96caffbe";
        g.beginPath();
        g.moveTo(l, b);
        g.lineTo(l, b - 2 * gap);
        g.stroke();
        g.setLineDash([]);
      }
  }
  for (const [lat, lon] of Object.values(names)) {
    const u = (lon - 69) / 20,
      v = (31.4 - merc(lat)) / 20,
      b = x + dx * u - dy * v,
      c = y - gap + q * (dy * u + dx * v);
    const top = c - size * (0.06 + 0.085 * rng(lon) + 0.02 * Math.sin(t + lon));
    g.strokeStyle = "#a2ceff";
    g.beginPath();
    g.moveTo(b, c);
    g.lineTo(b, top);
    g.stroke();
    glow(g, b, top, 13, "#4193ffbd");
    g.beginPath();
    g.arc(b, top, 2.8, 0, 7);
    g.fillStyle = "#ebf8ff";
    g.fill();
  }
  if (!stackPaused) stackFrame = requestAnimationFrame(drawStack);
}
terrainSheet.onload = () => {
  stackTiles = null;
  if (view === "explorer") startStack();
};
terrainSheet.src = "assets/relief.webp";
$("stackPlay").onclick = () => {
  stackPaused = !stackPaused;
  startStack();
};
new ResizeObserver(() => {
  if (view === "explorer") startStack();
}).observe(stack);
reduceMotion.addEventListener("change", (e) => {
  stackPaused = windPaused = e.matches;
  if (view === "explorer") startStack();
  if (view === "simulator") updateWind(windInputs);
});
// Small locators use only the project’s ten city coordinates.
function locator(place) {
  const points = names[place] ? [place] : provinces[place];
  if (!points) return "";
  const xy = (lon, lat) => [(lon - 60) * 3.4, (41.9 - merc(lat)) * 3.4];
  const outline = pk
    .map((p) =>
      xy(...p)
        .map((n) => n.toFixed(1))
        .join(","),
    )
    .join(" ");
  return (
    '<svg class="locator" aria-hidden="true" viewBox="0 0 63 63"><polygon points="' +
    outline +
    '"/>' +
    points
      .map((k) => {
        const [lat, lon] = names[k],
          [x, y] = xy(lon, lat);
        return '<circle cx="' + x + '" cy="' + y + '" r="3.9"/>';
      })
      .join("") +
    "</svg>"
  );
}
function placeCell(name) {
  return locator(name) + esc(name);
}
function episodeMap(name) {
  if (!names[name]) return "";
  const [lat, lon] = names[name],
    x = (lon - 45) * 68.2667,
    y = (45 - merc(lat)) * 68.2667;
  return (
    '<svg class="episodeMap" viewBox="' +
    (x - 305) +
    " " +
    (y - 150) +
    ' 480 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><image width="3264" height="1920" href="assets/relief.webp"/><circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="28" fill="#588dee66" stroke="#cbe1ff" stroke-width="2"/><circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="10" fill="white"/></svg>'
  );
}
window.addEventListener("hashchange", navigate);
loadOverview();
navigate();
