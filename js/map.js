
/* VRS ROUTE GUIDER - Bengaluru Map */

const vrsMap = new maplibregl.Map({
  container: "map",
  style: "https://tiles.openfreemap.org/styles/liberty",
  center: [77.5946, 12.9716],
  zoom: 11
});

vrsMap.addControl(
  new maplibregl.NavigationControl(),
  "bottom-right"
);

vrsMap.on("load", () => {
  console.log("VRS Bengaluru map loaded.");

  if (typeof loadJourneyLocations === "function") {
    loadJourneyLocations();
  }
});

document.getElementById("zoomIn")?.addEventListener("click", () => {
  vrsMap.zoomIn();
});

document.getElementById("zoomOut")?.addEventListener("click", () => {
  vrsMap.zoomOut();
});

document.getElementById("resetMap")?.addEventListener("click", () => {
  vrsMap.flyTo({
    center: [77.5946, 12.9716],
    zoom: 11
  });
});
