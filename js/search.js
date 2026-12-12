
const searchToggle = document.getElementById("searchToggle");
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");

searchToggle.addEventListener("click", () => {
  searchForm.classList.toggle("open");

  if (searchForm.classList.contains("open")) {
    searchInput.focus();
  }
});

searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const query = searchInput.value.trim();

  if (!query) return;

  document.getElementById("mapStatus").textContent =
    "Searching Bengaluru...";

  try {
    const url =
      "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=" +
      encodeURIComponent(query + ", Bengaluru");

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Search service unavailable");
    }

    const results = await response.json();

    if (!results.length) {
      document.getElementById("mapStatus").textContent =
        "Location not found";

      return;
    }

    const place = results[0];

    vrsMap.flyTo({
      center: [
        Number(place.lon),
        Number(place.lat)
      ],
      zoom: 15,
      speed: 1.2
    });

    document.getElementById("mapStatus").textContent =
      place.display_name.split(",").slice(0, 2).join(",");

    searchForm.classList.remove("open");

  } catch (error) {
    console.error(error);

    document.getElementById("mapStatus").textContent =
      "Search unavailable. Try again.";
  }
});
