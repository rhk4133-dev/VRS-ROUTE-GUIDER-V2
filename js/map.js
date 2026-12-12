
const VRS_MAP_CENTER = [77.5946, 12.9716];

const vrsMap = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/liberty",
    center: VRS_MAP_CENTER,
    zoom: 11,
    pitch: 0,
    bearing: 0,
    maxPitch: 75,
    attributionControl: true
});

vrsMap.addControl(
    new maplibregl.NavigationControl({
        showCompass: false,
        showZoom: false
    }),
    "top-right"
);

vrsMap.on("load", () => {
    document.getElementById("mapStatus").textContent =
        "VRS map ready · Bengaluru";

    // Restore a journey submitted from index.html.
    if (typeof loadSavedJourney === "function") {
        loadSavedJourney();
    }
});

vrsMap.on("error", (event) => {
    console.error("VRS map error:", event.error);

    document.getElementById("mapStatus").textContent =
        "Map loading problem. Check your connection.";
});

document.getElementById("zoomIn").addEventListener("click", () => {
    vrsMap.zoomIn();
});

document.getElementById("zoomOut").addEventListener("click", () => {
    vrsMap.zoomOut();
});

document.getElementById("resetMap").addEventListener("click", () => {
    vrsMap.flyTo({
        center: VRS_MAP_CENTER,
        zoom: 11,
        pitch: 0,
        bearing: 0,
        speed: 1.2
    });
});
