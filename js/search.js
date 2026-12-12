
/* =====================================================
   VRS ROUTE GUIDER
   File: js/search.js
   Bengaluru location search and journey navigation
===================================================== */

const startInput = document.getElementById("startInput");
const endInput = document.getElementById("endInput");

const startSuggestions = document.getElementById("startSuggestions");
const endSuggestions = document.getElementById("endSuggestions");

const findButton = document.getElementById("findButton");
const swapButton = document.getElementById("swapButton");
const dataStatus = document.getElementById("dataStatus");

const BENGALURU_VIEWBOX = {
  left: 77.35,
  right: 77.85,
  top: 13.25,
  bottom: 12.75
};

let searchTimers = {
  start: null,
  end: null
};

let requestControllers = {
  start: null,
  end: null
};

function setStatus(message, isError = false) {
  dataStatus.textContent = message;
  dataStatus.style.color = isError ? "#fb7185" : "#91a5bd";
}

function hideSuggestions(container) {
  container.classList.remove("show");
  container.innerHTML = "";
}

function showSuggestions(container, places, input) {
  container.innerHTML = "";

  if (!places.length) {
    const empty = document.createElement("div");
    empty.className = "suggestion-item";
    empty.textContent = "No matching places found";
    container.appendChild(empty);
    container.classList.add("show");
    return;
  }

  places.forEach(place => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion-item";

    const name = document.createElement("span");
    name.textContent = place.name;

    const detail = document.createElement("small");
    detail.textContent = place.address || "Bengaluru";

    button.appendChild(name);
    button.appendChild(detail);

    button.addEventListener("click", () => {
      input.value = place.name;

      input.dataset.latitude = place.lat;
      input.dataset.longitude = place.lon;

      hideSuggestions(container);
      setStatus("Location selected. Enter the other location.");
    });

    container.appendChild(button);
  });

  container.classList.add("show");
}

function isInsideBengaluru(lat, lon) {
  return (
    lat >= BENGALURU_VIEWBOX.bottom &&
    lat <= BENGALURU_VIEWBOX.top &&
    lon >= BENGALURU_VIEWBOX.left &&
    lon <= BENGALURU_VIEWBOX.right
  );
}

async function searchPlaces(query, type) {
  const input = type === "start" ? startInput : endInput;

  const container =
    type === "start" ? startSuggestions : endSuggestions;

  if (query.trim().length < 3) {
    hideSuggestions(container);
    return;
  }

  if (requestControllers[type]) {
    requestControllers[type].abort();
  }

  const controller = new AbortController();
  requestControllers[type] = controller;

  const url = new URL(
    "https://nominatim.openstreetmap.org/search"
  );

  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("q", query + ", Bengaluru, Karnataka, India");
  url.searchParams.set("limit", "7");
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set("viewbox", "77.35,13.25,77.85,12.75");
  url.searchParams.set("bounded", "1");

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "Accept": "application/json"
      }
    });

    if (!response.ok) {
      throw new Error("Location search unavailable");
    }

    const results = await response.json();

    const places = results
      .filter(item => {
        const lat = Number(item.lat);
        const lon = Number(item.lon);

        return (
          Number.isFinite(lat) &&
          Number.isFinite(lon) &&
          isInsideBengaluru(lat, lon)
        );
      })
      .map(item => {
        const address = item.address || {};

        const name =
          item.name ||
          item.display_name.split(",")[0];

        return {
          name,
          address: item.display_name,
          lat: Number(item.lat),
          lon: Number(item.lon)
        };
      });

    if (input.value.trim() !== query.trim()) return;

    showSuggestions(container, places, input);

  } catch (error) {
    if (error.name === "AbortError") return;

    console.error("Location search error:", error);

    setStatus(
      "Location search failed. Check your internet connection.",
      true
    );
  }
}

function setupLocationSearch(input, container, type) {
  input.addEventListener("input", () => {
    input.dataset.latitude = "";
    input.dataset.longitude = "";

    clearTimeout(searchTimers[type]);

    const query = input.value.trim();

    if (query.length < 3) {
      hideSuggestions(container);
      return;
    }

    searchTimers[type] = setTimeout(() => {
      searchPlaces(query, type);
    }, 500);
  });

  input.addEventListener("focus", () => {
    if (input.value.trim().length >= 3) {
      searchPlaces(input.value.trim(), type);
    }
  });
}

setupLocationSearch(startInput, startSuggestions, "start");
setupLocationSearch(endInput, endSuggestions, "end");

/* SWAP LOCATIONS */

swapButton.addEventListener("click", () => {
  const oldStart = {
    value: startInput.value,
    lat: startInput.dataset.latitude,
    lon: startInput.dataset.longitude
  };

  const oldEnd = {
    value: endInput.value,
    lat: endInput.dataset.latitude,
    lon: endInput.dataset.longitude
  };

  startInput.value = oldEnd.value;
  startInput.dataset.latitude = oldEnd.lat;
  startInput.dataset.longitude = oldEnd.lon;

  endInput.value = oldStart.value;
  endInput.dataset.latitude = oldStart.lat;
  endInput.dataset.longitude = oldStart.lon;

  hideSuggestions(startSuggestions);
  hideSuggestions(endSuggestions);
});

/* CLOSE SUGGESTIONS WHEN CLICKING OUTSIDE */

document.addEventListener("click", event => {
  if (!startSuggestions.parentElement.contains(event.target)) {
    hideSuggestions(startSuggestions);
  }

  if (!endSuggestions.parentElement.contains(event.target)) {
    hideSuggestions(endSuggestions);
  }
});

/* FIND JOURNEY */

findButton.addEventListener("click", () => {
  const from = startInput.value.trim();
  const to = endInput.value.trim();

  if (!from || !to) {
    setStatus("Please enter both starting point and destination.", true);
    return;
  }

  if (from.toLowerCase() === to.toLowerCase()) {
    setStatus("Starting point and destination cannot be the same.", true);
    return;
  }

  const fromLat = startInput.dataset.latitude;
  const fromLon = startInput.dataset.longitude;

  const toLat = endInput.dataset.latitude;
  const toLon = endInput.dataset.longitude;

  if (
    !fromLat || !fromLon ||
    !toLat || !toLon
  ) {
    setStatus(
      "Please select both locations from the suggestions.",
      true
    );
    return;
  }

  const journey = {
    from,
    to,
    fromLat: Number(fromLat),
    fromLon: Number(fromLon),
    toLat: Number(toLat),
    toLon: Number(toLon)
  };

  findButton.disabled = true;
  findButton.textContent = "Opening route map...";

  sessionStorage.setItem(
    "vrsJourney",
    JSON.stringify(journey)
  );

  window.location.href = "route.html";
});
