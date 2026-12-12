
import { showBmtcRouteInfo } from "./routes.js";

/* =====================================================
   VRS ROUTE GUIDER V2
   Bengaluru map and journey information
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

/* Read selected journey */

let journey = null;

try {
  journey = JSON.parse(
    sessionStorage.getItem("vrsJourney") || "null"
  );
} catch (error) {
  console.error("Could not read journey:", error);
}

if (journey) {
  journeyFrom.textContent = journey.from;
  journeyTo.textContent = journey.to;
} else {
  journeyFrom.textContent = "Not selected";
  journeyTo.textContent = "Not selected";
}

/* Create journey information button */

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

/* Close journey information panel */

if (closeBusPanel && busPanel) {
  closeBusPanel.addEventListener("click", () => {
    busPanel.classList.add("hidden");
  });
}

/* Create map */

const map = new maplibregl.Map({
  container: "map",

  style:
    "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",

  center: BENGALURU_CENTER,

  zoom: 11.5,

  pitch: 45,

  bearing: 0,

  antialias: true
});

/* Map controls */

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

/* Journey markers */

function addJourneyMarker(coordinates, color, title) {
  return new maplibregl.Marker({
    color
  })
    .setLngLat(coordinates)
    .setPopup(
      new maplibregl.Popup({
        offset: 25
      }).setText(title)
    )
    .addTo(map);
}

/* Draw road route */

async function drawJourneyRoad() {
  if (!journey) {
    updateStatus(
      "Bengaluru map loaded. Select a journey from the homepage."
    );
    return;
  }

  const fromLon = Number(journey.fromLon);
  const fromLat = Number(journey.fromLat);
  const toLon = Number(journey.toLon);
  const toLat = Number(journey.toLat);

  const coordinates = [
    fromLon,
    fromLat,
    toLon,
    toLat
  ];

  if (!coordinates.every(Number.isFinite)) {
    updateStatus(
      "Journey coordinates are missing. Please select both locations again."
    );
    return;
  }

  const start = [fromLon, fromLat];
  const end = [toLon, toLat];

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

  map.fitBounds(
    [start, end],
    {
      padding: {
        top: 120,
        bottom: 100,
        left: 80,
        right: 80
      },
      maxZoom: 15,
      duration: 1200
    }
  );

  updateStatus("Loading road route...");

  try {
    const url =
      "https://router.project-osrm.org/route/v1/driving/" +
      `${fromLon},${fromLat};${toLon},${toLat}` +
      "?overview=full&geometries=geojson";

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Road routing service unavailable");
    }

    const data = await response.json();

    if (
      data.code !== "Ok" ||
      !data.routes ||
      data.routes.length === 0
    ) {
      throw new Error("No road route found");
    }

    const routeGeometry = data.routes[0].geometry;

    map.addSource("journey-road", {
      type: "geojson",
      data: {
        type: "Feature",
        geometry: routeGeometry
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

    const distanceKm = (
      data.routes[0].distance / 1000
    ).toFixed(1);

    updateStatus(
      `Road route displayed: ${distanceKm} km. Not a confirmed BMTC route.`
    );

  } catch (error) {
    console.error("Road route error:", error);

    updateStatus(
      "Map loaded, but the road route could not be retrieved."
    );
  }
}

/* Map loaded */

map.on("load", async () => {
  console.log("VRS Bengaluru map loaded.");

  if (journey) {
    await drawJourneyRoad();
  } else {
    updateStatus(
      "Bengaluru map loaded. Select a journey from the homepage."
    );
  }
});

/* Map errors */

map.on("error", (event) => {
  console.error("Map error:", event.error || event);

  updateStatus(
    "Map loading problem. Check your internet connection."
  );
});
