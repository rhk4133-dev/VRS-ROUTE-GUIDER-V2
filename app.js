
const fromInput = document.getElementById("fromInput");
const toInput = document.getElementById("toInput");

const fromSuggestions = document.getElementById("fromSuggestions");
const toSuggestions = document.getElementById("toSuggestions");

const searchBtn = document.getElementById("searchBtn");
const statusText = document.getElementById("status");

const mapSection = document.getElementById("mapSection");
const reclaimMap = document.getElementById("reclaimMap");
const journeyText = document.getElementById("journeyText");

let stops = [];
let selectedFrom = "";
let selectedTo = "";

// Load Bengaluru BMTC stop database
async function loadStops() {
  try {
    statusText.textContent = "Loading BMTC bus stops...";

    const response = await fetch("./bmtc-data.json.gz");

    if (!response.ok) {
      throw new Error("BMTC database file not found");
    }

    const compressed = await response.arrayBuffer();

    const stream = new Blob([compressed])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));

    const text = await new Response(stream).text();
    const data = JSON.parse(text);

    const uniqueStops = new Map();

    data.stops.forEach(stop => {
      const name = String(stop[1] || "").trim();

      if (!name) return;

      const key = name.toLowerCase().replace(/\s+/g, " ");

      if (!uniqueStops.has(key)) {
        uniqueStops.set(key, name);
      }
    });

    stops = [...uniqueStops.values()].sort();

    statusText.textContent =
      `BMTC stops loaded: ${stops.length}. Enter your journey.`;

  } catch (error) {
    console.error(error);
    statusText.textContent =
      "Could not load BMTC stops. Check bmtc-data.json.gz.";
  }
}

// Show stop suggestions
function showSuggestions(input, box, type) {
  const query = input.value.trim().toLowerCase();

  box.innerHTML = "";
  box.style.display = "none";

  if (query.length < 2) return;

  const matches = stops
    .filter(name => name.toLowerCase().includes(query))
    .slice(0, 10);

  if (matches.length === 0) return;

  matches.forEach(name => {
    const item = document.createElement("div");

    item.className = "suggestion-item";
    item.textContent = name;

    item.addEventListener("click", () => {
      input.value = name;

      if (type === "from") {
        selectedFrom = name;
      } else {
        selectedTo = name;
      }

      box.innerHTML = "";
      box.style.display = "none";
    });

    box.appendChild(item);
  });

  box.style.display = "block";
}

// FROM autocomplete
fromInput.addEventListener("input", () => {
  selectedFrom = "";
  showSuggestions(fromInput, fromSuggestions, "from");
});

// TO autocomplete
toInput.addEventListener("input", () => {
  selectedTo = "";
  showSuggestions(toInput, toSuggestions, "to");
});

// Hide suggestions when tapping outside
document.addEventListener("click", event => {
  if (!event.target.closest(".input-group")) {
    fromSuggestions.style.display = "none";
    toSuggestions.style.display = "none";
  }
});

// Search journey
searchBtn.addEventListener("click", () => {
  const from = selectedFrom;
  const to = selectedTo;

  if (!from || !to) {
    statusText.textContent =
      "Please select both bus stops from the suggestions.";
    return;
  }

  if (from.toLowerCase() === to.toLowerCase()) {
    statusText.textContent =
      "Starting point and destination cannot be the same.";
    return;
  }

  statusText.textContent = "Opening your BMTC journey map...";

  journeyText.textContent = `${from} → ${to}`;

  mapSection.hidden = false;

  const plan = `${from} to ${to}`;

  reclaimMap.src =
    "https://maps.reclaim.city/bengaluru/?plan=" +
    encodeURIComponent(plan);

  mapSection.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  statusText.textContent =
    "Your journey map has been requested.";
});

// Load database
loadStops();
