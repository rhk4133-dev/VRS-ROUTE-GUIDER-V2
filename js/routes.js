
/* =====================================================
   VRS ROUTE GUIDER - JOURNEY AND SELECTED BUS ROUTE
   ===================================================== */

const VRS_PLAN_API =
  "https://api.reclaim.city/transit/v1/plan";

const VRS_ROUTE_API =
  "https://api.reclaim.city/transit/v1/route";

let vrsSelectedRouteSource = false;
let vrsSelectedStopMarkers = [];

function vrsGetSearchLocations() {
  const params = new URLSearchParams(location.search);

  let start = params.get("start") || "";
  let destination = params.get("destination") || "";

  if (!start || !destination) {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem("vrsJourney") || "{}"
      );

      start = start || saved.start || "";
      destination = destination || saved.destination || "";
    } catch (error) {
      console.warn("Could not read saved VRS journey", error);
    }
  }

  return { start, destination };
}

function vrsGetRoutesFromPlan(data) {
  const routes = new Set();

  (data.options || []).forEach(option => {
    (option.legs || []).forEach(leg => {
      if (leg.bus) routes.add(String(leg.bus).trim());
    });
  });

  return [...routes];
}

function vrsDrawSelectedRoute(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return false;
  }

  const valid = coordinates.every(point =>
    Array.isArray(point) &&
    point.length >= 2 &&
    Number.isFinite(Number(point[0])) &&
    Number.isFinite(Number(point[1]))
  );

  if (!valid) return false;

  const geojson = {
    type: "Feature",
    properties: {},
    geometry: {
      type: "LineString",
      coordinates
    }
  };

  const source = vrsMap.getSource("vrs-selected-bus-route");

  if (source) {
    source.setData(geojson);
  } else {
    vrsMap.addSource("vrs-selected-bus-route", {
      type: "geojson",
      data: geojson
    });

    vrsMap.addLayer({
      id: "vrs-selected-bus-route-casing",
      type: "line",
      source: "vrs-selected-bus-route",
      layout: {
        "line-cap": "round",
        "line-join": "round"
      },
      paint: {
        "line-color": "#ffffff",
        "line-width": 9,
        "line-opacity": .85
      }
    });

    vrsMap.addLayer({
      id: "vrs-selected-bus-route-line",
      type: "line",
      source: "vrs-selected-bus-route",
      layout: {
        "line-cap": "round",
        "line-join": "round"
      },
      paint: {
        "line-color": "#2879f6",
        "line-width": 5
      }
    });

    vrsSelectedRouteSource = true;
  }

  const bounds = coordinates.reduce(
    (bounds, point) => bounds.extend(point),
    new maplibregl.LngLatBounds(coordinates[0], coordinates[0])
  );

  vrsMap.fitBounds(bounds, {
    padding: {
      top: 80,
      bottom: 80,
      left: 430,
      right: 80
    },
    maxZoom: 15,
    duration: 900
  });

  return true;
}

function vrsClearSelectedRoute() {
  if (vrsMap.getLayer("vrs-selected-bus-route-line")) {
    vrsMap.removeLayer("vrs-selected-bus-route-line");
  }

  if (vrsMap.getLayer("vrs-selected-bus-route-casing")) {
    vrsMap.removeLayer("vrs-selected-bus-route-casing");
  }

  if (vrsMap.getSource("vrs-selected-bus-route")) {
    vrsMap.removeSource("vrs-selected-bus-route");
  }

  vrsSelectedRouteSource = false;

  vrsSelectedStopMarkers.forEach(marker => marker.remove());
  vrsSelectedStopMarkers = [];
}

function vrsGetDirections(data) {
  if (Array.isArray(data.directions)) return data.directions;
  if (Array.isArray(data.variants)) return data.variants;
  if (Array.isArray(data.routes)) return data.routes;
  if (Array.isArray(data.route?.directions)) return data.route.directions;
  return [];
}

function vrsGetStops(direction) {
  return direction.stops ||
    direction.stop_list ||
    direction.stop_times ||
    [];
}

function vrsStopCoordinates(stop) {
  const lat = Number(
    stop.lat ?? stop.latitude ?? stop.stop_lat
  );

  const lon = Number(
    stop.lon ?? stop.lng ?? stop.longitude ?? stop.stop_lon
  );

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < 12 ||
    lat > 13.5 ||
    lon < 76.5 ||
    lon > 78.5
  ) return null;

  return [lon, lat];
}

function vrsStopName(stop) {
  if (typeof stop === "string") return stop;

  return String(
    stop.name ||
    stop.stop_name ||
    stop.stop ||
    stop.stop_id ||
    "Bus stop"
  );
}

function vrsRenderStops(stops) {
  const container = document.getElementById("busStops");
  container.replaceChildren();

  if (!stops.length) {
    container.innerHTML =
      '<p class="empty-stops">No stop list was supplied by the route service.</p>';
    return;
  }

  stops.forEach((stop, index) => {
    const item = document.createElement("div");
    item.className = "stop-item";

    if (index === 0) item.classList.add("first");
    if (index === stops.length - 1) item.classList.add("last");

    const dot = document.createElement("span");
    dot.className = "stop-dot";

    const name = document.createElement("div");
    name.className = "stop-name";
    name.textContent = vrsStopName(stop);

    item.append(dot, name);
    container.appendChild(item);

    const coordinates = vrsStopCoordinates(stop);

    if (coordinates) {
      const markerElement = document.createElement("div");
      markerElement.className = "vrs-stop-marker";
      markerElement.style.cssText =
        "width:12px;height:12px;border-radius:50%;background:#3478f6;border:2px solid white;box-shadow:0 1px 5px #0008";

      const marker = new maplibregl.Marker({
        element: markerElement
      }).setLngLat(coordinates).addTo(vrsMap);

      vrsSelectedStopMarkers.push(marker);
    }
  });
}

function vrsExtractShapeCoordinates(direction) {
  const candidates = [
    direction.coordinates,
    direction.shape?.coordinates,
    direction.geometry?.coordinates,
    direction.shape_coordinates,
    direction.path
  ];

  for (const candidate of candidates) {
    if (
      Array.isArray(candidate) &&
      candidate.length > 1 &&
      Array.isArray(candidate[0])
    ) {
      return candidate.map(point => [
        Number(point[0]),
        Number(point[1])
      ]);
    }
  }

  return null;
}

async function vrsLoadSelectedRoute(bus) {
  const message = document.getElementById("routeMessage");
  const title = document.getElementById("selectedDirectionShort");

  vrsClearSelectedRoute();

  document.getElementById("busStops").innerHTML =
    '<p class="empty-stops">Loading route information...</p>';

  message.textContent = "Loading route and stop information...";

  try {
    const url = new URL(VRS_ROUTE_API);
    url.searchParams.set("system", "bmtc");
    url.searchParams.set("route", bus.route);

    const response = await fetch(url.toString());

    if (!response.ok) {
      throw new Error("Route service returned HTTP " + response.status);
    }

    const data = await response.json();
    const directions = vrsGetDirections(data);

    if (!directions.length) {
      throw new Error("No route directions were returned.");
    }

    // Choose the direction with the most matching stops near this bus.
    let selected = directions[0];

    const stops = vrsGetStops(selected);

    const destination =
      selected.towards ||
      selected.destination ||
      selected.headsign ||
      selected.name ||
      "Direction not provided";

    title.textContent = destination;

    document.getElementById("selectedBusDirection").textContent =
      "Towards " + destination;

    document.getElementById("selectedDirectionShort").textContent =
      destination;

    document.getElementById("selectedRouteLabel").textContent =
      bus.route;

    vrsRenderStops(stops);

    const coordinates = vrsExtractShapeCoordinates(selected);

    if (coordinates) {
      vrsDrawSelectedRoute(coordinates);
      message.textContent = "Route line and stops displayed.";
    } else {
      const stopCoordinates = stops
        .map(vrsStopCoordinates)
        .filter(Boolean);

      if (stopCoordinates.length >= 2) {
        vrsDrawSelectedRoute(stopCoordinates);
        message.textContent =
          "Route line drawn using the available stop coordinates.";
      } else {
        message.textContent =
          "Stop list loaded. The route service did not supply drawable coordinates.";
      }
    }

  } catch (error) {
    console.error("VRS selected route error:", error);

    document.getElementById("busStops").innerHTML =
      '<p class="empty-stops">Route details could not be loaded. Please try again.</p>';

    message.textContent = error.message;
  }
}

async function vrsLoadJourney() {
  const { start, destination } = vrsGetSearchLocations();

  if (!start || !destination) {
    vrsSetMapStatus("Search for a start and destination from Home");
    return;
  }

  vrsSetMapStatus(
    "Finding BMTC buses: " + start + " → " + destination
  );

  try {
    const url = new URL(VRS_PLAN_API);
    url.searchParams.set("system", "bmtc");
    url.searchParams.set("from", start);
    url.searchParams.set("to", destination);

    const response = await fetch(url.toString());

    if (!response.ok) {
      throw new Error("BMTC planner returned HTTP " + response.status);
    }

    const data = await response.json();

    if (data.error) {
      throw new Error(data.error);
    }

    const routes = vrsGetRoutesFromPlan(data);

    if (!routes.length) {
      vrsSetMapStatus("No BMTC bus routes found for this journey");
      return;
    }

    vrsSetMapStatus(
      "Tracking selected journey routes: " + routes.join(", ")
    );

    vrsStartBusTracking(routes);

  } catch (error) {
    console.error("VRS journey planner error:", error);
    vrsSetMapStatus("BMTC journey error: " + error.message);
  }
}

vrsMap.on("load", vrsLoadJourney);
