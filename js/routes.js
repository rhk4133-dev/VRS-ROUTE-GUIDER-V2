
/*
  VRS ROUTE GUIDER
  File: js/routes.js

  Handles BMTC journey information.

  IMPORTANT:
  This file does not create fake buses or fake BMTC routes.
  Real route information must come from a verified transit data source.
*/

export function showBmtcRouteInfo(journey) {
  const busPanel = document.getElementById("busPanel");
  const busList = document.getElementById("busList");

  if (!busPanel || !busList) {
    console.error("VRS: Bus information panel not found.");
    return;
  }

  busPanel.classList.remove("hidden");

  if (!journey || !journey.from || !journey.to) {
    busList.innerHTML = `
      <div class="route-message">
        <h3>Journey not selected</h3>
        <p>Please select a starting point and destination on the homepage.</p>
      </div>
    `;
    return;
  }

  busList.innerHTML = `
    <div class="route-message">

      <div class="route-message-icon">🚌</div>

      <h3>BMTC journey</h3>

      <div class="route-location">
        <span class="location-dot start-dot"></span>
        <div>
          <small>STARTING POINT</small>
          <strong>${escapeHTML(journey.from)}</strong>
        </div>
      </div>

      <div class="route-location">
        <span class="location-dot end-dot"></span>
        <div>
          <small>DESTINATION</small>
          <strong>${escapeHTML(journey.to)}</strong>
        </div>
      </div>

      <div class="route-data-notice">
        <strong>BMTC route data not connected yet</strong>
        <p>
          No bus number, stop sequence or service availability
          will be displayed until a verified BMTC transit source
          is connected.
        </p>
      </div>

      <div class="live-data-notice">
        <span class="live-dot"></span>
        Live vehicle positions are not available yet.
      </div>

    </div>
  `;
}

export function closeBmtcRouteInfo() {
  const busPanel = document.getElementById("busPanel");

  if (busPanel) {
    busPanel.classList.add("hidden");
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return entities[character];
  });
}
