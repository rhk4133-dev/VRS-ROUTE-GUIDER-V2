
/* VRS ROUTE GUIDER - Location Search */

const VRS_JOURNEY_KEY = "vrsJourney";

function getVrsJourney() {
  const params = new URLSearchParams(window.location.search);

  let start = params.get("start");
  let destination = params.get("destination");

  if (!start || !destination) {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(VRS_JOURNEY_KEY)
      );

      start = start || saved?.start;
      destination = destination || saved?.destination;
    } catch (error) {
      console.warn("Could not read saved journey.");
    }
  }

  return { start, destination };
}

// Home page
const homeForm = document.getElementById("homeSearchForm");

if (homeForm) {
  homeForm.addEventListener("submit", event => {
    event.preventDefault();

    const start = document
      .getElementById("startLocation")
      .value.trim();

    const destination = document
      .getElementById("destinationLocation")
      .value.trim();

    if (!start || !destination) {
      alert("Please enter both locations.");
      return;
    }

    if (start.toLowerCase() === destination.toLowerCase()) {
      alert("Starting location and destination cannot be the same.");
      return;
    }

    sessionStorage.setItem(
      VRS_JOURNEY_KEY,
      JSON.stringify({ start, destination })
    );

    const query = new URLSearchParams({ start, destination });

    window.location.href = "route.html?" + query.toString();
  });
}

// Map page: find the two places and show markers.
async function geocodeVrsLocation(place) {
  const query = place + ", Bengaluru, Karnataka, India";

  const url =
    "https://nominatim.openstreetmap.org/search?" +
    new URLSearchParams({
      q: query,
      format: "json",
      limit: "1",
      countrycodes: "in"
    });

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Location search failed.");
  }

  const results = await response.json();

  if (!results.length) {
    throw new Error("Could not find: " + place);
  }

  return {
    name: results[0].display_name,
    coordinates: [
      Number(results[0].lon),
      Number(results[0].lat)
    ]
  };
}

let vrsStartMarker = null;
let vrsDestinationMarker = null;

async function loadJourneyLocations() {
  const journey = getVrsJourney();

  if (!journey.start || !journey.destination) {
    console.warn("No journey locations were supplied.");
    return;
  }

  const summary = document.getElementById("journeySummary");

  if (summary) {
    summary.textContent =
      journey.start + " → " + journey.destination;
  }

  try {
    const [start, destination] = await Promise.all([
      geocodeVrsLocation(journey.start),
      geocodeVrsLocation(journey.destination)
    ]);

    if (vrsStartMarker) vrsStartMarker.remove();
    if (vrsDestinationMarker) vrsDestinationMarker.remove();

    vrsStartMarker = new maplibregl.Marker({
      color: "#24b47e"
    })
      .setLngLat(start.coordinates)
      .setPopup(new maplibregl.Popup().setText("Start: " + journey.start))
      .addTo(vrsMap);

    vrsDestinationMarker = new maplibregl.Marker({
      color: "#ef5350"
    })
      .setLngLat(destination.coordinates)
      .setPopup(
        new maplibregl.Popup().setText(
          "Destination: " + journey.destination
        )
      )
      .addTo(vrsMap);

    const bounds = new maplibregl.LngLatBounds();

    bounds.extend(start.coordinates);
    bounds.extend(destination.coordinates);

    vrsMap.fitBounds(bounds, {
      padding: {
        top: 90,
        bottom: 100,
        left: window.innerWidth > 600 ? 440 : 45,
        right: 65
      },
      maxZoom: 14,
      duration: 1200
    });

  } catch (error) {
    console.error("VRS location error:", error);

    if (summary) {
      summary.textContent =
        "Journey: " + journey.start + " → " + journey.destination +
        ". Map location could not be found.";
    }
  }
}
