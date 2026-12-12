
/* =========================================================
   VRS ROUTE GUIDER
   BMTC journey planner connection
   ========================================================= */

const VRS_TRANSIT_API =
  "https://api.reclaim.city/transit/v1";

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("routeSearchForm");
  const startInput = document.getElementById("routeStart");
  const destinationInput =
    document.getElementById("routeDestination");

  if (!form || !startInput || !destinationInput) {
    console.error("VRS: Route search form was not found.");
    return;
  }

  // Create the BMTC results area automatically.
  let resultsPanel = document.getElementById("bmtcResults");

  if (!resultsPanel) {
    resultsPanel = document.createElement("section");
    resultsPanel.id = "bmtcResults";
    resultsPanel.style.cssText = `
      position: relative;
      z-index: 5;
      margin: 12px;
      padding: 16px;
      border-radius: 14px;
      background: #101e38;
      color: #ffffff;
      max-height: 300px;
      overflow-y: auto;
      font-family: Arial, sans-serif;
    `;

    const mapElement = document.getElementById("map");

    if (mapElement) {
      mapElement.insertAdjacentElement("afterend", resultsPanel);
    } else {
      document.body.appendChild(resultsPanel);
    }
  }

  function showMessage(message) {
    resultsPanel.replaceChildren();

    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    paragraph.style.margin = "0";
    resultsPanel.appendChild(paragraph);
  }

  function showJourney(data) {
    resultsPanel.replaceChildren();

    const heading = document.createElement("h3");
    heading.textContent = "BMTC Bus Journey Options";
    heading.style.marginTop = "0";
    resultsPanel.appendChild(heading);

    const note = document.createElement("p");
    note.textContent =
      "Journey planner response from the BMTC transit data service:";
    resultsPanel.appendChild(note);

    const output = document.createElement("pre");
    output.textContent = JSON.stringify(data, null, 2);
    output.style.cssText = `
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font-size: 12px;
      line-height: 1.5;
      color: #dceaff;
    `;

    resultsPanel.appendChild(output);
  }

  async function findBmtcJourney(start, destination) {
    showMessage("Finding BMTC journey options...");

    const params = new URLSearchParams({
      system: "bmtc",
      from: start,
      to: destination
    });

    const url = `${VRS_TRANSIT_API}/plan?${params}`;

    try {
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`Transit service returned ${response.status}`);
      }

      const data = await response.json();

      if (data.error) {
        throw new Error(data.error);
      }

      showJourney(data);

    } catch (error) {
      console.error("VRS BMTC planner error:", error);

      showMessage(
        "BMTC journey options could not be loaded. " +
        "Please check your internet connection and try again. " +
        error.message
      );
    }
  }

  // Stop the normal form submission and request BMTC options.
  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const start = startInput.value.trim();
    const destination = destinationInput.value.trim();

    if (!start || !destination) {
      showMessage("Enter both your starting point and destination.");
      return;
    }

    if (start.toLowerCase() === destination.toLowerCase()) {
      showMessage("Start and destination cannot be the same.");
      return;
    }

    findBmtcJourney(start, destination);
  });

  // Restore locations when the page opens from the home page.
  const params = new URLSearchParams(window.location.search);
  const start = params.get("start");
  const destination = params.get("destination");

  if (start && destination) {
    startInput.value = start;
    destinationInput.value = destination;
    findBmtcJourney(start, destination);
  }
});
