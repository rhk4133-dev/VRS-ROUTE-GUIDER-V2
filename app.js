
const fromInput = document.getElementById("fromStop");
const toInput = document.getElementById("toStop");
const fromSuggestions = document.getElementById("fromSuggestions");
const toSuggestions = document.getElementById("toSuggestions");
const searchBtn = document.getElementById("searchBtn");
const statusBox = document.getElementById("status");
const resultsBox = document.getElementById("results");

const GPS_URL =
    "https://maps.reclaim.city/bengaluru/rt/vehicle_positions.json";

const TRIPS_URL =
    "https://maps.reclaim.city/bengaluru/rt/trip_updates.json";

let stopsByName = new Map();
let stopById = new Map();
let routesById = new Map();

let selectedFrom = null;
let selectedTo = null;
let dataReady = false;
let searchActive = false;

let map;
let busMarkers = new Map();
let stopMarkers = [];

const MAX_GPS_AGE = 5 * 60;
const REFRESH_INTERVAL = 15000;

// -----------------------------
// MAP
// -----------------------------

function initializeMap() {
    map = L.map("map").setView([12.9716, 77.5946], 12);

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19
        }
    ).addTo(map);
}

// -----------------------------
// LOAD BMTC DATA
// -----------------------------

async function loadBMTCData() {
    try {
        statusBox.textContent = "Loading BMTC bus database...";

        let data;

        try {
            const response = await fetch("bmtc-data.json.gz");

            if (!response.ok) {
                throw new Error("Gzip dataset unavailable");
            }

            if (!("DecompressionStream" in window)) {
                throw new Error("Gzip is not supported");
            }

            const compressed = await response.arrayBuffer();

            const stream = new Blob([compressed])
                .stream()
                .pipeThrough(new DecompressionStream("gzip"));

            data = await new Response(stream).json();

        } catch (error) {
            const response = await fetch("bmtc-data.json");

            if (!response.ok) {
                throw new Error("BMTC database could not be loaded");
            }

            data = await response.json();
        }

        processBMTCData(data);

        dataReady = true;

        statusBox.textContent =
            `${stopById.size.toLocaleString()} BMTC stops loaded.`;

    } catch (error) {
        console.error(error);
        statusBox.textContent =
            "BMTC database loading failed. Check your dataset file.";
    }
}

function processBMTCData(data) {
    if (!Array.isArray(data.stops) ||
        !Array.isArray(data.routes)) {
        throw new Error("Invalid BMTC database");
    }

    stopsByName.clear();
    stopById.clear();
    routesById.clear();

    for (const stop of data.stops) {
        const [id, name, latitude, longitude] = stop;

        const item = {
            id: String(id),
            name: String(name),
            latitude: Number(latitude),
            longitude: Number(longitude)
        };

        stopById.set(item.id, item);

        const key = normalizeName(item.name);

        if (!stopsByName.has(key)) {
            stopsByName.set(key, {
                name: item.name,
                ids: []
            });
        }

        stopsByName.get(key).ids.push(item.id);
    }

    for (const route of data.routes) {
        const [routeId, number, name, description, variants] = route;

        const routeObject = {
            id: String(routeId),
            number: String(number),
            name: String(name),
            variants: variants || []
        };

        routesById.set(routeObject.id, routeObject);
    }
}

function normalizeName(name) {
    return String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

// -----------------------------
// STOP SUGGESTIONS
// -----------------------------

function showSuggestions(input, box, type) {
    const query = normalizeName(input.value);

    box.innerHTML = "";

    if (query.length < 2) return;

    let count = 0;

    for (const [key, stop] of stopsByName) {
        if (!key.includes(query)) continue;

        const item = document.createElement("div");
        item.className = "suggestion-item";
        item.textContent = stop.name;

        item.addEventListener("click", () => {
            input.value = stop.name;
            box.innerHTML = "";

            if (type === "from") {
                selectedFrom = stop;
            } else {
                selectedTo = stop;
            }
        });

        box.appendChild(item);

        count++;

        if (count >= 10) break;
    }
}

fromInput.addEventListener("input", () => {
    selectedFrom = null;
    showSuggestions(fromInput, fromSuggestions, "from");
});

toInput.addEventListener("input", () => {
    selectedTo = null;
    showSuggestions(toInput, toSuggestions, "to");
});

document.addEventListener("click", event => {
    if (!fromInput.contains(event.target) &&
        !fromSuggestions.contains(event.target)) {
        fromSuggestions.innerHTML = "";
    }

    if (!toInput.contains(event.target) &&
        !toSuggestions.contains(event.target)) {
        toSuggestions.innerHTML = "";
    }
});

// -----------------------------
// STOP MARKERS
// -----------------------------

function clearStopMarkers() {
    stopMarkers.forEach(marker => map.removeLayer(marker));
    stopMarkers = [];
}

function showJourneyStops() {
    clearStopMarkers();

    const start = stopById.get(selectedFrom.ids[0]);
    const end = stopById.get(selectedTo.ids[0]);

    if (!start || !end) return;

    const startMarker = L.marker([
        start.latitude,
        start.longitude
    ]).addTo(map).bindPopup("Starting stop: " + start.name);

    const endMarker = L.marker([
        end.latitude,
        end.longitude
    ]).addTo(map).bindPopup("Destination: " + end.name);

    stopMarkers.push(startMarker, endMarker);

    const bounds = L.latLngBounds([
        [start.latitude, start.longitude],
        [end.latitude, end.longitude]
    ]);

    map.fitBounds(bounds, { padding: [40, 40] });
}

// -----------------------------
// LIVE FEED
// -----------------------------

async function fetchJSON(url) {
    const response = await fetch(url, {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error("Live feed unavailable: " + response.status);
    }

    return response.json();
}

function getTripUpdates(data) {
    const updates = new Map();

    for (const entity of data.entity || []) {
        const tripUpdate = entity.tripUpdate;
        const tripId = tripUpdate?.trip?.tripId;

        if (!tripId) continue;

        updates.set(String(tripId), tripUpdate);
    }

    return updates;
}

function getVehicleTrips(data) {
    const vehicles = [];

    for (const entity of data.entity || []) {
        const vehicle = entity.vehicle;

        if (!vehicle?.position || !vehicle?.trip?.tripId) {
            continue;
        }

        vehicles.push(vehicle);
    }

    return vehicles;
}

// Check whether a bus has both selected stops ahead,
// in the correct order.
function servesJourney(tripUpdate) {
    const updates = tripUpdate.stopTimeUpdate || [];

    const startIds = new Set(selectedFrom.ids);
    const endIds = new Set(selectedTo.ids);

    let startFound = false;

    for (const stopUpdate of updates) {
        const stopId = String(stopUpdate.stopId || "");

        if (!stopId) continue;

        if (!startFound && startIds.has(stopId)) {
            startFound = true;
            continue;
        }

        if (startFound && endIds.has(stopId)) {
            return true;
        }
    }

    return false;
}

// -----------------------------
// DISPLAY LIVE BUSES
// -----------------------------

function createBusIcon() {
    return L.divIcon({
        className: "",
        html: '<div class="bus-marker">🚌</div>',
        iconSize: [38, 38],
        iconAnchor: [19, 19]
    });
}

function updateBusMarker(vehicle, route, tripUpdate) {
    const position = vehicle.position;

    const lat = Number(position.latitude);
    const lon = Number(position.longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return;
    }

    const vehicleId =
        vehicle.vehicle?.id ||
        vehicle.vehicle?.label ||
        vehicle.trip.tripId;

    const markerText = [
        "BMTC " + route.number,
        "Bus: " + vehicleId,
        "GPS position received"
    ].join("<br>");

    let marker = busMarkers.get(vehicleId);

    if (!marker) {
        marker = L.marker([lat, lon], {
            icon: createBusIcon()
        }).addTo(map);

        busMarkers.set(vehicleId, marker);
    } else {
        marker.setLatLng([lat, lon]);
    }

    marker.bindPopup(markerText);
}

async function refreshLiveBuses() {
    if (!searchActive || !selectedFrom || !selectedTo) {
        return;
    }

    try {
        statusBox.textContent = "Checking live BMTC buses...";

        const [vehicleData, tripData] = await Promise.all([
            fetchJSON(GPS_URL),
            fetchJSON(TRIPS_URL)
        ]);

        const tripUpdates = getTripUpdates(tripData);
        const vehicles = getVehicleTrips(vehicleData);

        const found = new Set();
        const now = Date.now() / 1000;

        for (const vehicle of vehicles) {
            const tripId = String(vehicle.trip.tripId);

            const tripUpdate = tripUpdates.get(tripId);

            if (!tripUpdate || !servesJourney(tripUpdate)) {
                continue;
            }

            const routeId = String(vehicle.trip.routeId || "");
            const route = routesById.get(routeId);

            if (!route) {
                continue;
            }

            const gpsTime = Number(vehicle.timestamp || 0);

            if (!gpsTime || now - gpsTime > MAX_GPS_AGE ||
                gpsTime > now + 60) {
                continue;
            }

            const vehicleId =
                vehicle.vehicle?.id ||
                vehicle.vehicle?.label ||
                tripId;

            found.add(vehicleId);

            updateBusMarker(vehicle, route, tripUpdate);
        }

        // Remove buses no longer matching the journey
        for (const [id, marker] of busMarkers) {
            if (!found.has(id)) {
                map.removeLayer(marker);
                busMarkers.delete(id);
            }
        }

        resultsBox.innerHTML = "";

        if (found.size === 0) {
            statusBox.textContent =
                "No verified live bus currently has both selected stops ahead. Try again later.";
            return;
        }

        statusBox.textContent =
            `${found.size} matching live bus(es) found.`;

        const message = document.createElement("p");
        message.textContent =
            "Only buses with matching live trip updates and fresh GPS positions are shown.";

        resultsBox.appendChild(message);

    } catch (error) {
        console.error(error);

        statusBox.textContent =
            "Live BMTC feed could not be reached. Please retry.";
    }
}

// -----------------------------
// SEARCH
// -----------------------------

async function searchBuses() {
    if (!dataReady) {
        statusBox.textContent = "Please wait for BMTC data to load.";
        return;
    }

    if (!selectedFrom || !selectedTo) {
        statusBox.textContent =
            "Select both stops from the suggestions.";
        return;
    }

    if (selectedFrom.name === selectedTo.name) {
        statusBox.textContent =
            "Starting stop and destination cannot be the same.";
        return;
    }

    searchActive = true;

    for (const marker of busMarkers.values()) {
        map.removeLayer(marker);
    }

    busMarkers.clear();

    resultsBox.innerHTML = "";

    showJourneyStops();

    await refreshLiveBuses();
}

searchBtn.addEventListener("click", searchBuses);

// -----------------------------
// START APP
// -----------------------------

initializeMap();
loadBMTCData();

setInterval(refreshLiveBuses, REFRESH_INTERVAL);
