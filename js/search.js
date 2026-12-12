
const JOURNEY_KEY = "vrsJourney";

function showHomeMessage(message) {
    const element = document.getElementById("homeMessage");
    if (element) element.textContent = message;
}

// ========================================
// HOME PAGE SEARCH
// ========================================

const homeForm = document.getElementById("homeSearchForm");

if (homeForm) {
    homeForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const start =
            document.getElementById("startLocation").value.trim();

        const destination =
            document.getElementById("destinationLocation").value.trim();

        if (!start || !destination) {
            showHomeMessage("Enter both locations.");
            return;
        }

        if (start.toLowerCase() === destination.toLowerCase()) {
            showHomeMessage("Choose two different locations.");
            return;
        }

        const journey = { start, destination };

        sessionStorage.setItem(
            JOURNEY_KEY,
            JSON.stringify(journey)
        );

        window.location.href =
            "route.html?start=" + encodeURIComponent(start) +
            "&destination=" + encodeURIComponent(destination);
    });
}

// ========================================
// ROUTE PAGE SEARCH
// ========================================

const routeForm = document.getElementById("routeSearchForm");

if (routeForm) {
    routeForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const start =
            document.getElementById("routeStart").value.trim();

        const destination =
            document.getElementById("routeDestination").value.trim();

        if (!start || !destination) return;

        await findJourney(start, destination);
    });

    // Restore searched locations from URL.
    const params = new URLSearchParams(window.location.search);

    const start = params.get("start");
    const destination = params.get("destination");

    if (start) {
        document.getElementById("routeStart").value = start;
    }

    if (destination) {
        document.getElementById("routeDestination").value = destination;
    }

    // If route.html was opened from Home, map.js calls this on map load.
    window.loadSavedJourney = function() {
        if (start && destination) {
            findJourney(start, destination);
        } else {
            const saved = sessionStorage.getItem(JOURNEY_KEY);

            if (saved) {
                try {
                    const journey = JSON.parse(saved);

                    document.getElementById("routeStart").value =
                        journey.start || "";

                    document.getElementById("routeDestination").value =
                        journey.destination || "";

                    if (journey.start && journey.destination) {
                        findJourney(
                            journey.start,
                            journey.destination
                        );
                    }
                } catch (error) {
                    console.error("Invalid saved journey", error);
                }
            }
        }
    };
}

// ========================================
// GEOCODE LOCATION
// ========================================

async function getLocation(query) {
    const url =
        "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=" +
        encodeURIComponent(query + ", Bengaluru");

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Location search unavailable");
    }

    const results = await response.json();

    if (!results.length) {
        throw new Error("Location not found: " + query);
    }

    return {
        name: query,
        longitude: Number(results[0].lon),
        latitude: Number(results[0].lat)
    };
}

// ========================================
// DRAW JOURNEY ROUTE
// ========================================

let startMarker = null;
let destinationMarker = null;

async function findJourney(startName, destinationName) {
    const status = document.getElementById("mapStatus");

    status.textContent = "Finding your locations...";

    try {
        const [start, destination] = await Promise.all([
            getLocation(startName),
            getLocation(destinationName)
        ]);

        const startCoordinates = [
            start.longitude,
            start.latitude
        ];

        const destinationCoordinates = [
            destination.longitude,
            destination.latitude
        ];

        // Remove old markers.
        if (startMarker) startMarker.remove();
        if (destinationMarker) destinationMarker.remove();

        // Starting point marker.
        const startElement = document.createElement("div");
        startElement.style.cssText =
            "width:18px;height:18px;border:4px solid white;" +
            "border-radius:50%;background:#16a36a;" +
            "box-shadow:0 2px 8px #0005;";

        startMarker = new maplibregl.Marker({
            element: startElement
        })
        .setLngLat(startCoordinates)
        .setPopup(new maplibregl.Popup().setText("START: " + startName))
        .addTo(vrsMap);

        // Destination marker.
        const destinationElement = document.createElement("div");
        destinationElement.style.cssText =
            "width:18px;height:18px;border:4px solid white;" +
            "border-radius:50%;background:#d83b50;" +
            "box-shadow:0 2px 8px #0005;";

        destinationMarker = new maplibregl.Marker({
            element: destinationElement
        })
        .setLngLat(destinationCoordinates)
        .setPopup(
            new maplibregl.Popup().setText("DESTINATION: " + destinationName)
        )
        .addTo(vrsMap);

        status.textContent = "Connecting both locations...";

        // Get a road route from OSRM.
        const routeURL =
            "https://router.project-osrm.org/route/v1/driving/" +
            start.longitude + "," + start.latitude + ";" +
            destination.longitude + "," + destination.latitude +
            "?overview=full&geometries=geojson";

        const routeResponse = await fetch(routeURL);

        if (!routeResponse.ok) {
            throw new Error("Route service unavailable");
        }

        const routeData = await routeResponse.json();

        if (!routeData.routes || !routeData.routes.length) {
            throw new Error("No connecting route found");
        }

        const route = routeData.routes[0];

        const routeFeature = {
            type: "Feature",
            properties: {},
            geometry: route.geometry
        };

        // Add or update route line.
        if (vrsMap.getSource("vrs-journey")) {
            vrsMap.getSource("vrs-journey").setData({
                type: "FeatureCollection",
                features: [routeFeature]
            });
        } else {
            vrsMap.addSource("vrs-journey", {
                type: "geojson",
                data: {
                    type: "FeatureCollection",
                    features: [routeFeature]
                }
            });

            vrsMap.addLayer({
                id: "vrs-journey-line",
                type: "line",
                source: "vrs-journey",
                layout: {
                    "line-cap": "round",
                    "line-join": "round"
                },
                paint: {
                    "line-color": "#1677ff",
                    "line-width": 5,
                    "line-opacity": 0.9
                }
            });
        }

        // Fit map around both locations.
        const bounds = new maplibregl.LngLatBounds();

        route.geometry.coordinates.forEach(point => {
            bounds.extend(point);
        });

        vrsMap.fitBounds(bounds, {
            padding: {
                top: 190,
                bottom: 90,
                left: 55,
                right: 55
            },
            maxZoom: 15,
            duration: 1200
        });

        const distanceKm = (route.distance / 1000).toFixed(1);

        status.textContent =
            startName + " → " + destinationName +
            " · Road distance: " + distanceKm + " km";

        sessionStorage.setItem(
            JOURNEY_KEY,
            JSON.stringify({
                start: startName,
                destination: destinationName
            })
        );

    } catch (error) {
        console.error(error);

        status.textContent = error.message;
    }
}
