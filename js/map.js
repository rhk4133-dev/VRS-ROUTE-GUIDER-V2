
import { showBmtcRouteInfo } from "./routes.js";
import { initializeBusSystem } from "./buses.js";
import { add3DBus } from "./three-bus.js";

/* =====================================================
   VRS ROUTE GUIDER V2
   Main Bengaluru map
===================================================== */

const BENGALURU_CENTER = [77.5946, 12.9716];

const mapStatus = document.getElementById("mapStatus");
const journeyFrom = document.getElementById("journeyFrom");
const journeyTo = document.getElementById("journeyTo");
const busPanel = document.getElementById("busPanel");
const closeBusPanel = document.getElementById("closeBusPanel");

function updateStatus(message) {
  if (mapStatus) {
    mapStatus.textContent = message;
  }
}

/* Read journey selected on homepage */

let journey = null;

try {
  journey = JSON.parse(
    sessionStorage.getItem("vrsJourney") || "null"
  );
} catch (error) {
  console.error("Journey reading error:", error);
}

if (journey) {
  if (journeyFrom) journeyFrom.textContent = journey.from;
  if (journeyTo) journeyTo.textContent = journey.to;
} else {
  if (journeyFrom) journeyFrom.textContent = "Not selected";
  if (journeyTo) journeyTo.textContent = "Not selected";
}

/* Journey information button */

const journeyButton = document.createElement("button");

journeyButton.type = "button";
journeyButton.textContent = "Journey information";
journeyButton.style.position = "absolute";
journeyButton.style.zIndex = "7";
journeyButton.style.top = "90px";
journeyButton.style.left = "15px";
journeyButton.style.padding = "12px 16px";
journeyButton.style.border = "1px solid rgba(255,255,255,0.15)";
journeyButton.style.borderRadius = "8px";
journeyButton.style.background = "#071426";
journeyButton.style.color = "white";
journeyButton.style.fontWeight = "bold";
journeyButton.style.cursor = "pointer";

document.querySelector(".route-main").appendChild(journeyButton);

journeyButton.addEventListener("click", () => {
  showBmtcRouteInfo(journey);
});

/* Close information panel */

if (closeBusPanel && busPanel) {
  closeBusPanel.addEventListener("click", () => {
    busPanel.classList.add("hidden");
  });
}

/* Initialize MapLibre */

const map = new maplibregl.Map({
  container: "map",
  style: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  center: BENGALURU_CENTER,
  zoom: 15,
  pitch: 55,
  bearing: 0,
  antialias: true
});

map.addControl(
  new maplibregl.NavigationControl({
    visualizePitch: true
  }),
  "top-right"
);

map.addControl(
  new maplibregl.ScaleControl({
    maxWidth: 100,
    unit: "metric"
  }),
  "bottom-right"
);

/* Add start and destination markers */

function addJourneyMarker(coordinates, color, title) {
  return new maplibregl.Marker({ color })
    .setLngLat(coordinates)
    .setPopup(
      new maplibregl.Popup({ offset: 25 }).setText(title)
    )
    .addTo(map);
}

/* Validate journey coordinates */

function getJourneyCoordinates() {
  if (!journey) return null;

  const fromLon = Number(journey.fromLon);
  const fromLat = Number(journey.fromLat);
  const toLon = Number(journey.toLon);
  const toLat = Number(journey.toLat);

  const values = [fromLon, fromLat, toLon, toLat];

  if (!values.every(Number.isFinite)) return null;

  if (
    fromLat < -90 || fromLat > 90 ||
    toLat < -90 || toLat > 90 ||
    fromLon < -180 || fromLon > 180 ||
    toLon < -180 || toLon > 180
  ) {
    return null;
  }

  return {
    start: [fromLon, fromLat],
    end: [toLon, toLat]
  };
}

/* Draw road route */

async function drawJourneyRoad() {
  const coordinates = getJourneyCoordinates();

  if (!coordinates) {
    updateStatus(
      "Bengaluru map loaded. Select both locations again to display your journey."
    );
    return;
  }

  const { start, end } = coordinates;

  addJourneyMarker(
    start,
    "#20d68a",
    "Starting point: " + journey.from
  );

  addJourneyMarker(
    end,
    "#ff5b63",
    "Destination: " + journey.to
  );

  map.fitBounds([start, end], {
    padding: {
      top: 130,
      bottom: 100,
      left: 80,
      right: 80
    },
    maxZoom: 16,
    duration: 1200
  });

  updateStatus("Loading road route...");

  try {
    const url =
      "https://router.project-osrm.org/route/v1/driving/" +
      `${start[0]},${start[1]};${end[0]},${end[1]}` +
      "?overview=full&geometries=geojson";

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Road routing service unavailable.");
    }

    const data = await response.json();

    if (
      data.code !== "Ok" ||
      !data.routes ||
      data.routes.length === 0
    ) {
      throw new Error("No road route found.");
    }

    map.addSource("journey-road", {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: data.routes[0].geometry
      }
    });

    map.addLayer({
      id: "journey-road-line",
      type: "line",
      source: "journey-road",
      layout: {
        "line-join": "round",
        "line-cap": "round"
      },
      paint: {
        "line-color": "#35a5ff",
        "line-width": 5,
        "line-opacity": 0.9
      }
    });

    const distance = (
      data.routes[0].distance / 1000
    ).toFixed(1);

    updateStatus(
      `Road route displayed: ${distance} km. This is not a confirmed BMTC bus route.`
    );

  } catch (error) {
    console.error("Road route error:", error);

    updateStatus(
      "Map loaded, but the road route could not be retrieved."
    );
  }
}

/* Load map and connect 3D bus */

map.on("load", async () => {
  console.log("VRS Bengaluru map loaded.");

  /* Connect bus marker system */

  initializeBusSystem(map);

  /* Add one stationary 3D demonstration bus */

  const coordinates = getJourneyCoordinates();

  const busLocation = coordinates
    ? {
        longitude: coordinates.start[0],
        latitude: coordinates.start[1]
      }
    : {
        longitude: BENGALURU_CENTER[0],
        latitude: BENGALURU_CENTER[1]
      };

  try {
    add3DBus(map, busLocation);
  } catch (error) {
    console.error("3D bus setup error:", error);

    updateStatus(
      "Map loaded, but the 3D bus could not be added."
    );
  }

  /* Draw selected journey */

  if (journey) {
    await drawJourneyRoad();
  } else {
    updateStatus(
      "Bengaluru map loaded. Select a journey from the homepage."
    );
  }
});

/* Map error handling */

map.on("error", (event) => {
  console.error("Map error:", event.error || event);

  updateStatus(
    "Map loading problem. Check your internet connection."
  );
});
