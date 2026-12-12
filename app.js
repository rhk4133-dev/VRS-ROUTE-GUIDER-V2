
const API = "https://api.reclaim.city/transit/v1";

const fromInput = document.getElementById("fromStop");
const toInput = document.getElementById("toStop");
const fromSuggestions = document.getElementById("fromSuggestions");
const toSuggestions = document.getElementById("toSuggestions");
const searchBtn = document.getElementById("searchBtn");
const statusBox = document.getElementById("status");
const resultsBox = document.getElementById("results");

let stopsByName = new Map();
let selectedFrom = null;
let selectedTo = null;
let dataReady = false;

let map;
let busMarkers = new Map();
let stopMarkers = [];
let activeRoutes = new Set();
let refreshTimer = null;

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

// ---------------- BMTC STOPS ----------------

async function loadBMTCData() {
    try {
        statusBox.textContent = "Loading Bengaluru bus stops...";

        const response = await fetch("bmtc-data.json.gz");

        if (!response.ok) {
            throw new Error("BMTC database file not found");
        }

        const compressed = await response.arrayBuffer();

        const stream = new Blob([compressed])
            .stream()
            .pipeThrough(new DecompressionStream("gzip"));

        const data = await new Response(stream).json();

        for (const stop of data.stops) {
            const name = String(stop[1]).trim();
            const key = normalize(name);

            if (!stopsByName.has(key)) {
                stopsByName.set(key, name);
            }
        }

        dataReady = true;
        statusBox.textContent = "BMTC bus stops loaded. Select your journey.";

    } catch (error) {
        console.error(error);
        statusBox.textContent = "BMTC database error: " + error.message;
    }
}

function normalize(value) {
    return String(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

// ---------------- AUTOCOMPLETE ----------------

function showSuggestions(input, box, type) {
    box.innerHTML = "";

    const query = normalize(input.value);

    if (query.length < 2) return;

    let count = 0;

    for (const [key, name] of stopsByName) {
        if (!key.includes(query)) continue;

        const item = document.createElement("div");
        item.className = "suggestion-item";
        item.textContent = name;

        item.addEventListener("click", () => {
            input.value = name;
            box.innerHTML = "";

            if (type === "from") {
                selectedFrom = name;
            } else {
                selectedTo = name;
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

// ---------------- API ----------------

async function apiGet(path, params = {}) {
    const url = new URL(API + path);

    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
    }

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Transit API error: " + response.status);
    }

    const data = await response.json();

    if (data.error) {
        throw new Error(data.error);
    }

    return data;
}

// ---------------- JOURNEY PLANNER ----------------

function collectRoutes(data) {
    const found = new Set();

    function scan(value) {
        if (!value || typeof value !== "object") return;

        if (Array.isArray(value)) {
            value.forEach(scan);
            return;
        }

        const routeValue =
            value.route_short_name ??
            value.route_number ??
            value.route;

        if (typeof routeValue === "string" ||
            typeof routeValue === "number") {
            const route = String(routeValue).trim();

            if (route && route.length <= 20) {
                found.add(route);
            }
        }

        for (const [key, child] of Object.entries(value)) {
            if (
                ["route_short_name", "route_number", "route"]
                    .includes(key)
            ) continue;

            scan(child);
        }
    }

    scan(data);

    return [...found];
}

// ---------------- MAP MARKERS ----------------

function clearBusMarkers() {
    for (const marker of busMarkers.values()) {
        map.removeLayer(marker);
    }

    busMarkers.clear();
}

function showJourneyMarkers() {
    stopMarkers.forEach(marker => map.removeLayer(marker));
    stopMarkers = [];

    // The journey planner's stop results will be used
    // for journey selection. Do not invent stop coordinates.
}

function extractBuses(data) {
    if (Array.isArray(data)) return data;

    for (const key of ["buses", "vehicles", "results", "items"]) {
        if (Array.isArray(data[key])) return data[key];
    }

    return [];
}

function getCoordinates(bus) {
    const lat = Number(
        bus.lat ?? bus.latitude ?? bus.position?.latitude
    );

    const lon = Number(
        bus.lon ?? bus.lng ?? bus.longitude ?? bus.position?.longitude
    );

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return null;
    }

    if (lat < 12.0 || lat > 13.5 ||
        lon < 76.5 || lon > 78.5) {
        return null;
    }

    return [lat, lon];
}

function getBusId(bus) {
    return String(
        bus.vehicle_id ??
        bus.registration ??
        bus.bus ??
        bus.id ??
        bus.label ??
        Math.random()
    );
}

function showBusMarker(bus, route) {
    const coordinates = getCoordinates(bus);

    if (!coordinates) return null;

    const id = getBusId(bus);

    const icon = L.divIcon({
        className: "",
        html: '<div class="bus-marker">🚌</div>',
        iconSize: [38, 38],
        iconAnchor: [19, 19]
    });

    let marker = busMarkers.get(id);

    if (!marker) {
        marker = L.marker(coordinates, { icon }).addTo(map);
        busMarkers.set(id, marker);
    } else {
        marker.setLatLng(coordinates);
    }

    marker.bindPopup(
        `<b>BMTC ${route}</b><br>` +
        `Bus: ${id}<br>` +
        `Live position`
    );

    return id;
}

// ---------------- LIVE ROUTE BUSES ----------------

async function loadRouteBuses(route) {
    const data = await apiGet("/buses", {
        system: "bmtc",
        route,
        limit: 100
    });

    return extractBuses(data);
}

async function refreshMatchingBuses() {
    if (!activeRoutes.size) return;

    const found = new Set();
    let total = 0;

    for (const route of activeRoutes) {
        try {
            const buses = await loadRouteBuses(route);

            for (const bus of buses) {
                const coordinates = getCoordinates(bus);

                if (!coordinates) continue;

                const fixAge = Number(
                    bus.fix_age_s ??
                    bus.age_s ??
                    bus.position_age_s ??
                    0
                );

                // Exclude positions explicitly marked stale.
                if (fixAge > 300) continue;

                const id = showBusMarker(bus, route);

                if (id) {
                    found.add(id);
                    total++;
                }
            }

        } catch (error) {
            console.error("Route GPS error:", route, error);
        }
    }

    for (const [id, marker] of busMarkers) {
        if (!found.has(id)) {
            map.removeLayer(marker);
            busMarkers.delete(id);
        }
    }

    if (total > 0) {
        statusBox.textContent =
            `${total} live bus position(s) found on matching routes.`;
    } else {
        statusBox.textContent =
            "No live GPS buses currently available on these routes.";
    }
}

// ---------------- SEARCH ----------------

async function searchBuses() {
    if (!dataReady) {
        statusBox.textContent = "Please wait for BMTC stops to load.";
        return;
    }

    if (!selectedFrom || !selectedTo) {
        statusBox.textContent =
            "Select FROM and TO using the suggestions.";
        return;
    }

    if (selectedFrom === selectedTo) {
        statusBox.textContent =
            "Choose two different bus stops.";
        return;
    }

    searchBtn.disabled = true;
    searchBtn.textContent = "Searching...";

    clearBusMarkers();
    activeRoutes.clear();
    resultsBox.innerHTML = "";

    try {
        statusBox.textContent = "Finding buses for your journey...";

        const journey = await apiGet("/plan", {
            system: "bmtc",
            from: selectedFrom,
            to: selectedTo,
            max: 6
        });

        const routes = collectRoutes(journey);

        if (!routes.length) {
            statusBox.textContent =
                "No bus routes found for this journey.";
            return;
        }

        routes.forEach(route => activeRoutes.add(route));

        const heading = document.createElement("h3");
        heading.textContent = "Buses for your journey";
        resultsBox.appendChild(heading);

        const routeText = document.createElement("p");
        routeText.textContent =
            "Matching BMTC route numbers: " + routes.join(", ");
        resultsBox.appendChild(routeText);

        showJourneyMarkers();

        statusBox.textContent =
            "Journey found. Checking live bus positions...";

        await refreshMatchingBuses();

        if (refreshTimer) clearInterval(refreshTimer);

        refreshTimer = setInterval(
            refreshMatchingBuses,
            15000
        );

    } catch (error) {
        console.error(error);

        statusBox.textContent =
            "Journey search failed: " + error.message;

    } finally {
        searchBtn.disabled = false;
        searchBtn.textContent = "Find Live Buses";
    }
}

searchBtn.addEventListener("click", searchBuses);

// ---------------- START ----------------

initializeMap();
loadBMTCData();
