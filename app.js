
const fromInput = document.getElementById("fromStop");
const toInput = document.getElementById("toStop");
const fromSuggestions = document.getElementById("fromSuggestions");
const toSuggestions = document.getElementById("toSuggestions");
const searchBtn = document.getElementById("searchBtn");
const statusBox = document.getElementById("status");
const resultsBox = document.getElementById("results");

const LIVE_BASE = "https://maps.reclaim.city/bengaluru/rt";

const GPS_URL = LIVE_BASE + "/vehicle_positions.json";
const TRIPS_URL = LIVE_BASE + "/trip_updates.json";
const STATUS_URL = LIVE_BASE + "/status.json";

const MAX_GPS_AGE = 5 * 60;
const REFRESH_INTERVAL = 15000;

let stopById = new Map();
let stopsByName = new Map();
let routesById = new Map();

let selectedFrom = null;
let selectedTo = null;
let dataReady = false;
let searchActive = false;

let map;
let busMarkers = new Map();
let stopMarkers = [];

initializeMap();

// ---------------- MAP ----------------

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

// ---------------- DATA ----------------

async function loadBMTCData() {
    try {
        statusBox.textContent = "Loading BMTC database...";

        let data;

        const response = await fetch("bmtc-data.json.gz");

        if (!response.ok) {
            throw new Error("BMTC gzip file not found");
        }

        if (!("DecompressionStream" in window)) {
            throw new Error("Browser does not support gzip loading");
        }

        const compressed = await response.arrayBuffer();

        const stream = new Blob([compressed])
            .stream()
            .pipeThrough(new DecompressionStream("gzip"));

        data = await new Response(stream).json();

        if (!Array.isArray(data.stops) ||
            !Array.isArray(data.routes)) {
            throw new Error("Invalid BMTC data format");
        }

        processData(data);

        dataReady = true;

        statusBox.textContent =
            `${stopById.size.toLocaleString()} BMTC stops loaded.`;

    } catch (error) {
        console.error("BMTC loading error:", error);
        statusBox.textContent =
            "BMTC database error: " + error.message;
    }
}

function processData(data) {
    stopById.clear();
    stopsByName.clear();
    routesById.clear();

    for (const stop of data.stops) {
        const [id, name, lat, lon] = stop;

        const item = {
            id: String(id),
            name: String(name),
            lat: Number(lat),
            lon: Number(lon)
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
        const [id, number, name] = route;

        routesById.set(String(id), {
            id: String(id),
            number: String(number),
            name: String(name)
        });
    }
}

function normalizeName(value) {
    return String(value)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

// ---------------- AUTOCOMPLETE ----------------

function showSuggestions(input, box, type) {
    box.innerHTML = "";

    const query = normalizeName(input.value);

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

        if (++count >= 10) break;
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

// ---------------- JOURNEY MARKERS ----------------

function clearStopMarkers() {
    stopMarkers.forEach(marker => map.removeLayer(marker));
    stopMarkers = [];
}

function showJourneyStops() {
    clearStopMarkers();

    const bounds = [];

    function addStops(group, label, color) {
        for (const id of group.ids) {
            const stop = stopById.get(id);

            if (!stop || !Number.isFinite(stop.lat) ||
                !Number.isFinite(stop.lon)) continue;

            const marker = L.circleMarker(
                [stop.lat, stop.lon],
                {
                    radius: 8,
                    color,
                    fillColor: color,
                    fillOpacity: 1
                }
            ).addTo(map);

            marker.bindPopup(label + ": " + stop.name);

            stopMarkers.push(marker);
            bounds.push([stop.lat, stop.lon]);
        }
    }

    addStops(selectedFrom, "FROM", "#16a34a");
    addStops(selectedTo, "TO", "#ea580c");

    if (bounds.length) {
        map.fitBounds(bounds, { padding: [40, 40] });
    }
}

// ---------------- LIVE DATA ----------------

async function fetchJSON(url) {
    const response = await fetch(url, {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error("Feed HTTP error " + response.status);
    }

    return response.json();
}

function readTripUpdates(data) {
    const result = new Map();

    for (const entity of data.entity || []) {
        const update = entity.tripUpdate;

        if (!update || !update.trip) continue;

        const tripId = String(update.trip.tripId || "");

        if (tripId) result.set(tripId, update);
    }

    return result;
}

function readVehicles(data) {
    return (data.entity || [])
        .map(entity => entity.vehicle)
        .filter(vehicle =>
            vehicle &&
            vehicle.position &&
            vehicle.trip &&
            vehicle.trip.tripId
        );
}

// Check selected stops in journey order
function busServesJourney(update) {
    const updates = update.stopTimeUpdate || [];

    const startIds = new Set(selectedFrom.ids);
    const endIds = new Set(selectedTo.ids);

    let startFound = false;

    for (const item of updates) {
        const id = String(item.stopId || "");

        if (!id) continue;

        if (!startFound && startIds.has(id)) {
            startFound = true;
            continue;
        }

        if (startFound && endIds.has(id)) {
            return true;
        }
    }

    return false;
}

// ---------------- BUS MARKERS ----------------

function busIcon() {
    return L.divIcon({
        className: "",
        html: '<div class="bus-marker">🚌</div>',
        iconSize: [38, 38],
        iconAnchor: [19, 19]
    });
}

function showBus(vehicle, route) {
    const position = vehicle.position;

    const lat = Number(position.latitude);
    const lon = Number(position.longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return null;
    }

    const vehicleId =
        String(vehicle.vehicle?.id ||
        vehicle.vehicle?.label ||
        vehicle.trip.tripId);

    const busNumber = route
        ? route.number
        : "Route ID " + (vehicle.trip.routeId || "unknown");

    const popup =
        "<b>BMTC " + busNumber + "</b><br>" +
        "Vehicle: " + vehicleId + "<br>" +
        "Live GPS position";

    let marker = busMarkers.get(vehicleId);

    if (!marker) {
        marker = L.marker([lat, lon], {
            icon: busIcon()
        }).addTo(map);

        busMarkers.set(vehicleId, marker);
    } else {
        marker.setLatLng([lat, lon]);
    }

    marker.bindPopup(popup);

    return vehicleId;
}

// ---------------- DIAGNOSTICS ----------------

async function refreshLiveBuses() {
    if (!searchActive) return;

    try {
        const [gpsData, tripData, feedStatus] =
            await Promise.all([
                fetchJSON(GPS_URL),
                fetchJSON(TRIPS_URL),
                fetchJSON(STATUS_URL)
            ]);

        const vehicles = readVehicles(gpsData);
        const tripUpdates = readTripUpdates(tripData);

        const now = Date.now() / 1000;

        let freshCount = 0;
        let matchedTrips = 0;
        let matchedStops = 0;
        let matchedRoutes = 0;

        const found = new Set();

        for (const vehicle of vehicles) {
            const gpsTime = Number(vehicle.timestamp || 0);

            if (!gpsTime ||
                now - gpsTime > MAX_GPS_AGE ||
                gpsTime > now + 60) {
                continue;
            }

            freshCount++;

            const tripId = String(vehicle.trip.tripId);
            const update = tripUpdates.get(tripId);

            if (!update) continue;

            matchedTrips++;

            if (!busServesJourney(update)) continue;

            matchedStops++;

            const routeId = String(
                vehicle.trip.routeId ||
                update.trip?.routeId ||
                ""
            );

            const route = routesById.get(routeId);

            if (route) matchedRoutes++;

            const vehicleId = showBus(vehicle, route);

            if (vehicleId) found.add(vehicleId);
        }

        // Remove old or unrelated markers
        for (const [id, marker] of busMarkers) {
            if (!found.has(id)) {
                map.removeLayer(marker);
                busMarkers.delete(id);
            }
        }

        resultsBox.innerHTML = "";

        if (found.size > 0) {
            statusBox.textContent =
                `${found.size} matching live buses found.`;

            const note = document.createElement("p");
            note.textContent =
                "Showing buses with fresh GPS and matching journey stops.";

            resultsBox.appendChild(note);

            return;
        }

        const age = Number(feedStatus.newest_fix_age_s);

        statusBox.textContent =
            "No matching live buses found. " +
            `GPS vehicles: ${freshCount}; ` +
            `matched trips: ${matchedTrips}; ` +
            `matching journeys: ${matchedStops}; ` +
            `local route IDs matched: ${matchedRoutes}.`;

        if (Number.isFinite(age)) {
            const info = document.createElement("p");
            info.textContent =
                `Newest feed GPS age: ${Math.round(age)} seconds.`;
            resultsBox.appendChild(info);
        }

        console.log("BMTC live-feed diagnostics:", {
            feedStatus,
            totalVehicles: vehicles.length,
            freshVehicles: freshCount,
            tripUpdates: tripUpdates.size,
            matchedTrips,
            matchingJourneys: matchedStops,
            localRouteMatches: matchedRoutes
        });

    } catch (error) {
        console.error("Live feed error:", error);

        statusBox.textContent =
            "Live feed error: " + error.message;
    }
}

// ---------------- SEARCH ----------------

async function searchBuses() {
    if (!dataReady) {
        statusBox.textContent =
            "Please wait for BMTC database to load.";
        return;
    }

    if (!selectedFrom || !selectedTo) {
        statusBox.textContent =
            "Choose both stops from the suggestions.";
        return;
    }

    if (selectedFrom.name === selectedTo.name) {
        statusBox.textContent =
            "Choose two different bus stops.";
        return;
    }

    searchActive = true;

    for (const marker of busMarkers.values()) {
        map.removeLayer(marker);
    }

    busMarkers.clear();

    resultsBox.innerHTML = "";

    showJourneyStops();

    statusBox.textContent = "Checking live BMTC buses...";

    await refreshLiveBuses();
}

searchBtn.addEventListener("click", searchBuses);

// ---------------- START ----------------

loadBMTCData();

setInterval(() => {
    if (searchActive) refreshLiveBuses();
}, REFRESH_INTERVAL);
