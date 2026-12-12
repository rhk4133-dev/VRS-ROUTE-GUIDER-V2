
/* =====================================================
   VRS ROUTE GUIDER - LIVE BMTC BUS MARKERS
   ===================================================== */

const VRS_BUS_API =
  "https://api.reclaim.city/transit/v1/buses";

const VRS_BUS_REFRESH_MS = 15000;

let vrsBusMarkers = new Map();
let vrsBusData = new Map();
let vrsActiveRoutes = [];
let vrsSelectedBusId = null;
let vrsBusRefreshTimer = null;

function vrsSetMapStatus(message) {
  const element = document.getElementById("mapStatus");
  if (element) element.textContent = message;
}

function vrsBusSvg() {
  return `
  <svg viewBox="0 0 90 72" aria-hidden="true">
    <defs>
      <linearGradient id="busTop" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#8dc8ff"/>
        <stop offset="1" stop-color="#2772d8"/>
      </linearGradient>
      <linearGradient id="busSide" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#1452a2"/>
        <stop offset="1" stop-color="#0b3473"/>
      </linearGradient>
    </defs>

    <!-- Shadow -->
    <path d="M13 22 L58 5 L82 17 L37 38 Z"
      fill="#15243a" opacity=".35"/>

    <!-- Main body side -->
    <path d="M13 17 L56 1 L78 12 L35 29 Z"
      fill="url(#busTop)" stroke="#e7f3ff" stroke-width="1.5"/>

    <!-- Front face -->
    <path d="M35 29 L78 12 L78 42 L35 59 Z"
      fill="url(#busSide)" stroke="#d6eaff" stroke-width="1.5"/>

    <!-- Left side -->
    <path d="M13 17 L35 29 L35 59 L13 46 Z"
      fill="#2567b8" stroke="#d6eaff" stroke-width="1.5"/>

    <!-- Roof windows -->
    <path d="M20 17 L54 5 L69 12 L35 25 Z"
      fill="#d5f0ff" stroke="#4d8bc9" stroke-width="1.2"/>

    <!-- Roof dividers -->
    <path d="M37 11 L51 19 M49 7 L64 14"
      stroke="#5482ae" stroke-width="1.5"/>

    <!-- Front windshield -->
    <path d="M41 31 L72 19 L72 32 L41 45 Z"
      fill="#a9dcff" stroke="#e7f3ff" stroke-width="1.3"/>

    <!-- Front lights -->
    <path d="M38 49 L44 47 L44 52 L38 55 Z" fill="#ffe9a6"/>
    <path d="M68 37 L74 34 L74 39 L68 42 Z" fill="#ffe9a6"/>

    <!-- Wheels -->
    <path d="M17 44 L24 48 L24 55 L17 51 Z" fill="#101827"/>
    <path d="M62 48 L69 44 L69 51 L62 55 Z" fill="#101827"/>

    <!-- Front bumper -->
    <path d="M35 54 L78 37 L78 43 L35 60 Z"
      fill="#dceaff"/>
  </svg>`;
}

function vrsExtractBuses(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.buses)) return data.buses;
  if (Array.isArray(data.vehicles)) return data.vehicles;
  if (Array.isArray(data.results)) return data.results;
  if (Array.isArray(data.data)) return data.data;
  if (Array.isArray(data.features)) {
    return data.features.map(feature => ({
      ...feature.properties,
      coordinates: feature.geometry?.coordinates
    }));
  }
  return [];
}

function vrsNormalizeBus(raw, requestedRoute) {
  const coordinates = raw.coordinates || raw.position?.coordinates;

  const lat = Number(
    raw.latitude ??
    raw.lat ??
    raw.position?.latitude ??
    coordinates?.[1]
  );

  const lon = Number(
    raw.longitude ??
    raw.lon ??
    raw.lng ??
    raw.position?.longitude ??
    coordinates?.[0]
  );

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < 12 ||
    lat > 13.5 ||
    lon < 76.5 ||
    lon > 78.5
  ) return null;

  const vehicle = raw.vehicle || {};

  const route = String(
    raw.route ||
    raw.route_number ||
    raw.routeNumber ||
    raw.route_short_name ||
    raw.working ||
    requestedRoute
  );

  const timestamp = Number(
    raw.timestamp ||
    raw.fix ||
    raw.position_timestamp ||
    0
  );

  const ageSeconds = timestamp
    ? Math.max(0, Math.floor(Date.now() / 1000 - timestamp))
    : (raw.age_seconds ?? raw.fix_age_s ?? null);

  return {
    id: String(
      raw.id ||
      raw.vehicle_id ||
      raw.vehicleId ||
      raw.registration ||
      raw.label ||
      vehicle.id ||
      `${route}-${lat}-${lon}`
    ),
    route,
    lat,
    lon,
    bearing: Number(
      raw.bearing ??
      raw.position?.bearing ??
      raw.heading ??
      0
    ),
    vehicle: String(
      raw.vehicle_number ||
      raw.registration ||
      raw.label ||
      vehicle.label ||
      vehicle.id ||
      "Not available"
    ),
    service: String(raw.service || raw.service_type || "BMTC"),
    ageSeconds
  };
}

function vrsMakeBusMarker(bus) {
  const element = document.createElement("div");
  element.className = "vrs-bus-marker";
  element.dataset.busId = bus.id;

  const model = document.createElement("div");
  model.className = "vrs-bus-model";
  model.innerHTML = vrsBusSvg();
  model.style.transform = `rotate(${bus.bearing}deg)`;

  const number = document.createElement("div");
  number.className = "vrs-bus-number";
  number.textContent = bus.route;

  element.append(model, number);

  element.addEventListener("click", () => {
    vrsSelectBus(bus.id);
  });

  return new maplibregl.Marker({
    element,
    anchor: "center"
  })
    .setLngLat([bus.lon, bus.lat])
    .addTo(vrsMap);
}

function vrsUpdateBusMarker(bus) {
  const marker = vrsBusMarkers.get(bus.id);

  if (!marker) {
    vrsBusMarkers.set(bus.id, vrsMakeBusMarker(bus));
    return;
  }

  marker.setLngLat([bus.lon, bus.lat]);

  const element = marker.getElement();
  const model = element.querySelector(".vrs-bus-model");

  if (model) {
    model.style.transform = `rotate(${bus.bearing}deg)`;
  }

  const number = element.querySelector(".vrs-bus-number");
  if (number) number.textContent = bus.route;
}

async function vrsLoadRouteBuses(route) {
  const url = new URL(VRS_BUS_API);
  url.searchParams.set("system", "bmtc");
  url.searchParams.set("route", route);

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error(`Route ${route}: HTTP ${response.status}`);
  }

  return response.json();
}

async function vrsRefreshBuses() {
  if (!vrsActiveRoutes.length) return;

  const responses = await Promise.allSettled(
    vrsActiveRoutes.map(async route => ({
      route,
      data: await vrsLoadRouteBuses(route)
    }))
  );

  const newBuses = new Map();
  let successCount = 0;

  responses.forEach(result => {
    if (result.status !== "fulfilled") {
      console.warn("BMTC route bus error:", result.reason);
      return;
    }

    successCount++;

    const { route, data } = result.value;
    const records = vrsExtractBuses(data);

    records.forEach(raw => {
      const bus = vrsNormalizeBus(raw, route);
      if (bus) newBuses.set(bus.id, bus);
    });
  });

  if (!successCount) {
    vrsSetMapStatus("BMTC live bus service unavailable");
    return;
  }

  newBuses.forEach(bus => {
    vrsUpdateBusMarker(bus);
  });

  for (const [id, marker] of vrsBusMarkers) {
    if (!newBuses.has(id)) {
      marker.remove();
      vrsBusMarkers.delete(id);
    }
  }

  vrsBusData = newBuses;

  if (vrsSelectedBusId && vrsBusData.has(vrsSelectedBusId)) {
    vrsUpdateSelectedBus();
  }

  vrsSetMapStatus(
    `${newBuses.size} matching BMTC buses · Checked ${new Date().toLocaleTimeString()}`
  );
}

function vrsStartBusTracking(routes) {
  vrsActiveRoutes = [...new Set(
    (routes || []).map(route => String(route).trim()).filter(Boolean)
  )];

  if (vrsBusRefreshTimer) {
    clearInterval(vrsBusRefreshTimer);
  }

  vrsBusMarkers.forEach(marker => marker.remove());
  vrsBusMarkers.clear();
  vrsBusData.clear();

  if (!vrsActiveRoutes.length) {
    vrsSetMapStatus("No matching BMTC route numbers found");
    return;
  }

  vrsRefreshBuses();

  vrsBusRefreshTimer = setInterval(
    vrsRefreshBuses,
    VRS_BUS_REFRESH_MS
  );
}

function vrsSelectBus(id) {
  const bus = vrsBusData.get(id);
  if (!bus) return;

  vrsSelectedBusId = id;

  document.querySelectorAll(".vrs-bus-marker").forEach(marker => {
    marker.classList.toggle(
      "selected",
      marker.dataset.busId === id
    );
  });

  const panel = document.getElementById("busPanel");
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");

  document.getElementById("selectedBusTitle").textContent =
    "BMTC " + bus.route;

  document.getElementById("selectedBusDirection").textContent =
    "Live bus information";

  document.getElementById("selectedVehicle").textContent =
    bus.vehicle;

  document.getElementById("selectedService").textContent =
    bus.service;

  document.getElementById("selectedGpsAge").textContent =
    bus.ageSeconds === null
      ? "Not provided"
      : bus.ageSeconds < 60
        ? bus.ageSeconds + " sec"
        : Math.floor(bus.ageSeconds / 60) + " min";

  document.getElementById("selectedBusStatus").textContent =
    "Bus selected · Position from BMTC feed";

  document.getElementById("selectedRouteLabel").textContent =
    bus.route;

  document.getElementById("selectedDirectionShort").textContent =
    "Loading...";

  vrsMap.flyTo({
    center: [bus.lon, bus.lat],
    zoom: Math.max(vrsMap.getZoom(), 14),
    pitch: 55,
    duration: 900
  });

  if (typeof vrsLoadSelectedRoute === "function") {
    vrsLoadSelectedRoute(bus);
  }
}

function vrsUpdateSelectedBus() {
  const bus = vrsBusData.get(vrsSelectedBusId);
  if (!bus) return;

  const age = bus.ageSeconds;

  document.getElementById("selectedGpsAge").textContent =
    age === null
      ? "Not provided"
      : age < 60
        ? age + " sec"
        : Math.floor(age / 60) + " min";

  document.getElementById("selectedBusStatus").textContent =
    "Position refreshed from BMTC feed";
}

function vrsCloseBusPanel() {
  const panel = document.getElementById("busPanel");
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");

  vrsSelectedBusId = null;

  document.querySelectorAll(".vrs-bus-marker").forEach(marker => {
    marker.classList.remove("selected");
  });

  if (typeof vrsClearSelectedRoute === "function") {
    vrsClearSelectedRoute();
  }
}

document.getElementById("closeBusPanel")
  ?.addEventListener("click", vrsCloseBusPanel);
