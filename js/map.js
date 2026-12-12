
/* VRS ROUTE GUIDER - MAP INITIALIZATION */

const vrsMap = new maplibregl.Map({
  container: "map",
  style: "https://tiles.openfreemap.org/styles/liberty",
  center: [77.5946, 12.9716],
  zoom: 11.5,
  pitch: 45,
  bearing: 0,
  antialias: true
});

vrsMap.addControl(
  new maplibregl.NavigationControl({
    showCompass: true,
    showZoom: false
  }),
  "top-right"
);

vrsMap.on("load", () => {
  const status = document.getElementById("mapStatus");
  if (status) status.textContent = "Bengaluru map loaded";
});

vrsMap.on("error", event => {
  console.warn("VRS map error:", event.error);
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
    zoom: 11.5,
    pitch: 45,
    bearing: 0,
    essential: true
  });
});
