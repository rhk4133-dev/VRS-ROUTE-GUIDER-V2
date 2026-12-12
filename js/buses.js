
/* =====================================================
   VRS ROUTE GUIDER V2
   File: js/buses.js

   BMTC live bus marker management.

   Only use genuine vehicle GPS data.
===================================================== */

const activeBuses = new Map();

let busMap = null;

/*
Expected bus data format:

{
  id: "vehicle-001",
  routeNumber: "BMTC route number",
  direction: "Destination or direction",
  latitude: 12.9716,
  longitude: 77.5946,
  updatedAt: "2026-12-12T10:00:00Z",
  status: "LIVE"
}
*/

/* Connect the bus system to MapLibre */

export function initializeBusSystem(map) {
  busMap = map;

  console.log("VRS bus marker system initialized.");

  return true;
}

/* Create a bus marker */

function createBusElement(bus) {
  const element = document.createElement("button");

  element.type = "button";
  element.className = "vrs-bus-marker";
  element.title = "BMTC bus " + bus.routeNumber;

  element.innerHTML = `
    <span class="vrs-bus-icon">🚌</span>
  `;

  element.style.width = "42px";
  element.style.height = "42px";
  element.style.border = "2px solid white";
  element.style.borderRadius = "50%";
  element.style.background = "#1678e8";
  element.style.color = "white";
  element.style.cursor = "pointer";
  element.style.boxShadow = "0 3px 12px rgba(0,0,0,0.4)";
  element.style.display = "grid";
  element.style.placeItems = "center";
  element.style.fontSize = "21px";

  return element;
}

/* Open bus information panel */

function showBusInformation(bus) {
  const panel = document.getElementById("busPanel");
  const list = document.getElementById("busList");

  if (!panel || !list) return;

  panel.classList.remove("hidden");

  const updatedAt = bus.updatedAt
    ? new Date(bus.updatedAt).toLocaleString()
    : "Not provided";

  list.replaceChildren();

  const container = document.createElement("div");
  container.className = "route-message";

  const heading = document.createElement("h3");
  heading.textContent = "BMTC Bus " + bus.routeNumber;

  const direction = document.createElement("p");
  direction.textContent = "Direction: " + (bus.direction || "Not provided");

  const status = document.createElement("p");
  status.textContent = "GPS status: " + (bus.status || "Not provided");

  const updated = document.createElement("p");
  updated.textContent = "Last updated: " + updatedAt;

  const note = document.createElement("p");
  note.textContent = "Vehicle location supplied by the connected data source.";

  [heading, direction, status, updated, note].forEach(item => {
    item.style.marginBottom = "14px";
    item.style.fontSize = "13px";
    item.style.lineHeight = "1.6";
    container.appendChild(item);
  });

  list.appendChild(container);
}

/* Validate incoming GPS data */

function isValidBus(bus) {
  if (!bus || !bus.id) return false;

  const latitude = Number(bus.latitude);
  const longitude = Number(bus.longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }

  if (latitude < -90 || latitude > 90) return false;
  if (longitude < -180 || longitude > 180) return false;

  if (!bus.routeNumber) return false;

  return true;
}

/* Add or update one bus */

export function updateBus(bus) {
  if (!busMap) {
    console.error("Initialize the VRS bus system first.");
    return false;
  }

  if (!isValidBus(bus)) {
    console.warn("Invalid bus GPS data:", bus);
    return false;
  }

  const latitude = Number(bus.latitude);
  const longitude = Number(bus.longitude);

  const existing = activeBuses.get(String(bus.id));

  if (existing) {
    existing.marker.setLngLat([longitude, latitude]);
    existing.data = bus;
    return true;
  }

  const element = createBusElement(bus);

  const marker = new maplibregl.Marker({
    element,
    anchor: "center"
  })
    .setLngLat([longitude, latitude])
    .addTo(busMap);

  element.addEventListener("click", () => {
    showBusInformation(bus);
  });

  activeBuses.set(String(bus.id), {
    marker,
    element,
    data: bus
  });

  return true;
}

/* Update multiple buses */

export function updateBuses(buses) {
  if (!Array.isArray(buses)) {
    console.error("Bus data must be an array.");
    return 0;
  }

  let updatedCount = 0;

  buses.forEach(bus => {
    if (updateBus(bus)) {
      updatedCount++;
    }
  });

  return updatedCount;
}

/* Remove a bus */

export function removeBus(busId) {
  const existing = activeBuses.get(String(busId));

  if (!existing) return false;

  existing.marker.remove();
  activeBuses.delete(String(busId));

  return true;
}

/* Clear all bus markers */

export function clearAllBuses() {
  activeBuses.forEach(bus => {
    bus.marker.remove();
  });

  activeBuses.clear();

  console.log("All VRS bus markers cleared.");
}

/* Get currently displayed buses */

export function getActiveBusCount() {
  return activeBuses.size;
}
