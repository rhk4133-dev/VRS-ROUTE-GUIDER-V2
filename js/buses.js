
/* =====================================================
   VRS ROUTE GUIDER - LIVE BMTC BUSES
   Bengaluru live bus positions
   ===================================================== */

const VRS_LIVE_BUS_API =
  "https://api.reclaim.city/transit/v1/buses";

const VRS_BUS_REFRESH_MS = 20000;

let vrsLiveBusMarkers = new Map();
let vrsLiveBusTimer = null;
let vrsSelectedBusRoutes = [];
let vrsLastBusUpdate = null;

function vrsCreateBusMarker(bus, mapCoordinates) {
  const wrapper = document.createElement("div");
  wrapper.className = "vrs-bus-marker";

  const busIcon = document.createElement("div");
  busIcon.className = "vrs-bus-icon";
  busIcon.textContent = "🚌";

  const label = document.createElement("div");
  label.className = "vrs-bus-label";
  label.textContent = bus.route || bus.vehicle || "BMTC";

  wrapper.appendChild(busIcon);
  wrapper.appendChild(label);

  const bearing = Number(bus.bearing || 0);
  busIcon.style.transform = `rotate(${bearing}deg)`;

  const popupContent = document.createElement("div");
  popupContent.style.cssText =
    "font-family:Arial;min-width:150px;color:#10213a";

  const heading = document.createElement("strong");
  heading.textContent = "BMTC " + (bus.route || "Bus");

  const vehicle = document.createElement("p");
  vehicle.textContent = "Vehicle: " + (bus.vehicle || "Not available");

  const age = document.createElement("p");
  age.textContent = "GPS age: " + (bus.ageText || "Unknown");

  popupContent.append(heading, vehicle, age);

  const marker = new maplibregl.Marker({
    element: wrapper,
    anchor: "center"
  })
    .setLngLat(mapCoordinates)
    .setPopup(new maplibregl.Popup({ offset: 20 }).setDOMContent(popupContent))
    .addTo(vrsMap);

  return marker;
}

function vrsExtractRouteNumbers(options) {
  const routes = new Set();

  (options || []).forEach(option => {
    (option.legs || []).forEach(leg => {
      if (leg.bus) routes.add(String(leg.bus).trim());
    });
  });

  return [...routes].filter(Boolean);
}

function vrsNormalizeBus(raw, requestedRoute) {
  const position = raw.position || raw;
  const trip = raw.trip || raw.tripDescriptor || {};

  const latitude = Number(
    position.latitude ?? raw.lat ?? raw.latitude
  );

  const longitude = Number(
    position.longitude ?? raw.lon ?? raw.lng ?? raw.longitude
  );

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < 12.0 ||
    latitude > 13.5 ||
    longitude < 76.5 ||
    longitude > 78.5
  ) {
    return null;
  }

  const vehicleData = raw.vehicle || raw.vehicleInfo || {};

  const route =
    raw.route ||
    raw.route_number ||
    raw.routeNumber ||
    raw.route_short_name ||
    trip.route_id ||
    trip.routeId ||
    requestedRoute;

  const timestamp =
    Number(raw.timestamp || raw.fix || raw.position_timestamp || 0);

  const ageSeconds = timestamp
    ? Math.max(0, Math.floor(Date.now() / 1000 - timestamp))
    : null;

  return {
    id: String(
      raw.id ||
      raw.vehicle_id ||
      raw.vehicleId ||
      vehicleData.id ||
      vehicleData.label ||
      `${route}-${latitude}-${longitude}`
    ),
    route: String(route || requestedRoute),
    vehicle: String(
      raw.vehicle_number ||
      raw.registration ||
      raw.label ||
      vehicleData.label ||
      vehicleData.id ||
      "Unknown"
    ),
    latitude,
    longitude,
    bearing: Number(position.bearing ?? raw.bearing ?? 0),
    ageSeconds,
    ageText: ageSeconds === null
      ? "Not provided"
      : ageSeconds < 60
        ? ageSeconds + " seconds"
        : Math.floor(ageSeconds / 60) + " minutes"
  };
}

function vrsFindBusRecords(data) {
  if (Array.isArray(data)) return data;

  if (Array.isArray(data.buses)) return data.buses;
  if (Array.isArray(data.vehicles)) return data.vehicles;
  if (Array.isArray(data.results)) return data.results;
  if (Array.isArray(data.data)) return data.data;

  // Some GTFS-Realtime JSON responses use entity[].vehicle.
  if (Array.isArray(data.entity)) {
    return data.entity
      .filter(item => item.vehicle)
      .map(item => item.vehicle);
  }

  return [];
}

async function vrsFetchBusesForRoute(route) {
  const params = new URLSearchParams({
    system: "bmtc",
    route
  });

  const response = await fetch(
    VRS_LIVE_BUS_API + "?" + params.toString()
  );

  if (!response.ok) {
    throw new Error(
      "BMTC live service returned " + response.status
    );
  }

  return response.json();
}

async function vrsRefreshLiveBuses() {
  if (!vrsSelectedBusRoutes.length) return;

  const results = await Promise.allSettled(
    vrsSelectedBusRoutes.map(async route => {
      const data = await vrsFetchBusesForRoute(route);
      return { route, data };
    })
  );

  let successfulRequests = 0;
  const foundBuses = new Map();

  results.forEach(result => {
    if (result.status !== "fulfilled") {
      console.warn("VRS live bus request failed:", result.reason);
      return;
    }

    successfulRequests++;

    const { route, data } = result.value;
    const records = vrsFindBusRecords(data);

    records.forEach(raw => {
      const bus = vrsNormalizeBus(raw, route);
      if (bus) foundBuses.set(bus.id, bus);
    });
  });

  if (!successfulRequests) {
    vrsShowLiveBusStatus(
      "Live BMTC data is temporarily unavailable."
    );
    return;
  }

  // Remove buses that no longer appear in the response.
  for (const [id, marker] of vrsLiveBusMarkers) {
    if (!foundBuses.has(id)) {
      marker.remove();
      vrsLiveBusMarkers.delete(id);
    }
  }

  // Create or move the remaining bus markers.
  foundBuses.forEach(bus => {
    const coordinates = [bus.longitude, bus.latitude];

    if (vrsLiveBusMarkers.has(bus.id)) {
      const marker = vrsLiveBusMarkers.get(bus.id);
      marker.setLngLat(coordinates);

      const element = marker.getElement();
      const icon = element.querySelector(".vrs-bus-icon");

      if (icon) {
        icon.style.transform = `rotate(${bus.bearing}deg)`;
      }
    } else {
      const marker = vrsCreateBusMarker(bus, coordinates);
      vrsLiveBusMarkers.set(bus.id, marker);
    }
  });

  vrsLastBusUpdate = new Date();

  vrsShowLiveBusStatus(
    foundBuses.size +
    " live bus(es) found · Updated " +
    vrsLastBusUpdate.toLocaleTimeString()
  );
}

function vrsShowLiveBusStatus(message) {
  let status = document.getElementById("vrsLiveStatus");

  if (!status) {
    status = document.createElement("div");
    status.id = "vrsLiveStatus";
    status.className = "vrs-live-status";

    const panel = document.getElementById("bmtcResults");

    if (panel) {
      panel.insertBefore(status, panel.querySelector(".timetable-note"));
    }
  }

  status.textContent = "● " + message;
}

function startVrsLiveBuses(options) {
  vrsSelectedBusRoutes = vrsExtractRouteNumbers(options);

  // Stop any previous polling.
  if (vrsLiveBusTimer) {
    clearInterval(vrsLiveBusTimer);
    vrsLiveBusTimer = null;
  }

  // Remove previous bus markers.
  vrsLiveBusMarkers.forEach(marker => marker.remove());
  vrsLiveBusMarkers.clear();

  if (!vrsSelectedBusRoutes.length) {
    vrsShowLiveBusStatus("No bus routes available to track.");
    return;
  }

  vrsShowLiveBusStatus(
    "Connecting to live BMTC buses for " +
    vrsSelectedBusRoutes.join(", ")
  );

  vrsRefreshLiveBuses();

  vrsLiveBusTimer = setInterval(
    vrsRefreshLiveBuses,
    VRS_BUS_REFRESH_MS
  );
}
