
/* =========================================================
   VRS ROUTE GUIDER
   Real BMTC journey options
   API: Reclaim City public transit planner
   ========================================================= */

const VRS_BMTC_API =
  "https://api.reclaim.city/transit/v1/plan";

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("routeSearchForm");
  const startInput = document.getElementById("routeStart");
  const destinationInput =
    document.getElementById("routeDestination");

  if (!form || !startInput || !destinationInput) {
    console.error("VRS: Route search form not found.");
    return;
  }

  // Journey results panel
  let panel = document.getElementById("bmtcResults");

  if (!panel) {
    panel = document.createElement("section");
    panel.id = "bmtcResults";

    panel.style.cssText = `
      position: fixed;
      z-index: 30;
      right: 16px;
      bottom: 105px;
      width: min(420px, calc(100vw - 32px));
      max-height: 48vh;
      overflow-y: auto;
      padding: 17px;
      box-sizing: border-box;
      border-radius: 17px;
      background: #101e38;
      color: #ffffff;
      box-shadow: 0 8px 30px rgba(0,0,0,.28);
      font-family: Arial, sans-serif;
      display: none;
    `;

    document.body.appendChild(panel);
  }

  const style = document.createElement("style");
  style.textContent = `
    #bmtcResults .vrs-heading {
      font-size: 18px;
      font-weight: 800;
      margin: 0 0 5px;
    }

    #bmtcResults .vrs-subheading {
      color: #b8c7df;
      font-size: 12px;
      margin: 0 0 13px;
    }

    #bmtcResults .vrs-option {
      background: #1b2c4b;
      border: 1px solid #344766;
      border-radius: 12px;
      padding: 13px;
      margin-top: 11px;
    }

    #bmtcResults .vrs-option.best {
      border: 1px solid #45c58a;
    }

    #bmtcResults .vrs-option-title {
      font-size: 12px;
      color: #9eb4d4;
      margin-bottom: 9px;
    }

    #bmtcResults .vrs-time {
      font-size: 21px;
      font-weight: 800;
      margin-bottom: 5px;
    }

    #bmtcResults .vrs-duration {
      font-size: 12px;
      color: #b8c7df;
      margin-bottom: 10px;
    }

    #bmtcResults .vrs-leg {
      border-top: 1px solid #344766;
      padding-top: 10px;
      margin-top: 10px;
    }

    #bmtcResults .vrs-bus {
      color: #80aaff;
      font-size: 16px;
      font-weight: 800;
      margin-bottom: 5px;
    }

    #bmtcResults .vrs-stop {
      font-size: 12px;
      line-height: 1.6;
      color: #e0e9f7;
    }

    #bmtcResults .vrs-map-link {
      display: inline-block;
      margin-top: 9px;
      color: #8db5ff;
      font-size: 12px;
      text-decoration: none;
      font-weight: 700;
    }

    #bmtcResults .vrs-close {
      float: right;
      border: 0;
      border-radius: 8px;
      background: #293c5c;
      color: white;
      padding: 6px 10px;
      cursor: pointer;
    }

    #bmtcResults .vrs-note {
      color: #b8c7df;
      font-size: 11px;
      line-height: 1.5;
      margin-top: 12px;
    }

    @media(max-width: 600px) {
      #bmtcResults {
        right: 8px !important;
        bottom: 95px !important;
        width: calc(100vw - 16px) !important;
        max-height: 43vh !important;
      }
    }
  `;

  document.head.appendChild(style);

  function element(tag, className, text) {
    const node = document.createElement(tag);

    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;

    return node;
  }

  function showMessage(message) {
    panel.replaceChildren();
    panel.style.display = "block";

    const close = element("button", "vrs-close", "Close");
    close.type = "button";
    close.addEventListener("click", () => {
      panel.style.display = "none";
    });

    panel.appendChild(close);
    panel.appendChild(
      element("h3", "vrs-heading", "BMTC Journey Planner")
    );
    panel.appendChild(
      element("p", "vrs-subheading", message)
    );
  }

  function addLeg(card, leg) {
    const legBox = element("div", "vrs-leg");

    if (leg.bus) {
      legBox.appendChild(
        element("div", "vrs-bus", "🚌 " + leg.bus)
      );

      legBox.appendChild(
        element(
          "div",
          "vrs-stop",
          "Towards: " + (leg.towards || "Destination")
        )
      );

      legBox.appendChild(
        element(
          "div",
          "vrs-stop",
          "Board: " + (leg.board || "Not available") +
          (leg.board_at ? " · " + leg.board_at : "")
        )
      );

      legBox.appendChild(
        element(
          "div",
          "vrs-stop",
          "Get down: " + (leg.alight || "Not available") +
          (leg.arrive_at ? " · " + leg.arrive_at : "")
        )
      );

      if (leg.stops !== undefined) {
        legBox.appendChild(
          element(
            "div",
            "vrs-stop",
            "Stops: " + leg.stops
          )
        );
      }

      if (leg.every_min) {
        legBox.appendChild(
          element(
            "div",
            "vrs-stop",
            "Timetable frequency: every " +
            leg.every_min + " minutes"
          )
        );
      }

    } else if (leg.walk_min !== undefined) {
      legBox.appendChild(
        element(
          "div",
          "vrs-stop",
          "🚶 Walk " + leg.walk_min + " minute(s)" +
          (leg.walk_m ? " · " + leg.walk_m + " m" : "")
        )
      );
    }

    if (leg.map) {
      const link = element("a", "vrs-map-link", "View this bus route ↗");
      link.href = leg.map;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      legBox.appendChild(link);
    }

    card.appendChild(legBox);
  }

  function showJourneys(data) {
    panel.replaceChildren();
    panel.style.display = "block";

    const close = element("button", "vrs-close", "Close");
    close.type = "button";
    close.addEventListener("click", () => {
      panel.style.display = "none";
    });

    panel.appendChild(close);

    panel.appendChild(
      element("h3", "vrs-heading", "BMTC Bus Routes")
    );

    const from = data.from?.name || startInput.value;
    const to = data.to?.name || destinationInput.value;

    panel.appendChild(
      element("p", "vrs-subheading", from + " → " + to)
    );

    const options = Array.isArray(data.options)
      ? data.options
      : [];

    if (options.length === 0) {
      panel.appendChild(
        element(
          "p",
          "",
          "No BMTC journey options were found for these locations."
        )
      );
      return;
    }

    options.forEach((option, index) => {
      const isBest =
        option.label === "Best" || index === 0;

      const card = element(
        "div",
        "vrs-option" + (isBest ? " best" : "")
      );

      card.appendChild(
        element(
          "div",
          "vrs-option-title",
          isBest ? "★ BEST JOURNEY" : "ALTERNATIVE " + index
        )
      );

      card.appendChild(
        element(
          "div",
          "vrs-time",
          (option.leave || "--:--") +
          " → " +
          (option.arrive || "--:--")
        )
      );

      card.appendChild(
        element(
          "div",
          "vrs-duration",
          (option.total_min ?? "--") +
          " min journey · " +
          (option.changes ?? 0) +
          " changes · " +
          (option.walk_min ?? 0) +
          " min walking"
        )
      );

      if (Array.isArray(option.legs)) {
        option.legs.forEach(leg => addLeg(card, leg));
      }

      panel.appendChild(card);
    });

    panel.appendChild(
      element(
        "p",
        "vrs-note",
        "Timetable information, not a guarantee of live bus arrival. " +
        "Check live departures before travelling."
      )
    );
  }

  async function searchBmtc(start, destination) {
    showMessage("Searching BMTC journeys...");

    const params = new URLSearchParams({
      system: "bmtc",
      from: start,
      to: destination
    });

    try {
      const response = await fetch(
        VRS_BMTC_API + "?" + params.toString()
      );

      const data = await response.json();

      if (!response.ok || data.error) {
        throw new Error(
          data.error || "BMTC service error: " + response.status
        );
      }

      showJourneys(data);

    } catch (error) {
      console.error("VRS BMTC error:", error);

      showMessage(
        "Could not load BMTC journeys. " + error.message
      );
    }
  }

  // BMTC journey search
  form.addEventListener("submit", event => {
    event.preventDefault();

    const start = startInput.value.trim();
    const destination = destinationInput.value.trim();

    if (!start || !destination) {
      showMessage("Enter both starting point and destination.");
      return;
    }

    if (start.toLowerCase() === destination.toLowerCase()) {
      showMessage("Start and destination cannot be the same.");
      return;
    }

    searchBmtc(start, destination);
  });

  // Automatically search when coming from the home page
  const query = new URLSearchParams(window.location.search);
  const start = query.get("start");
  const destination = query.get("destination");

  if (start && destination) {
    startInput.value = start;
    destinationInput.value = destination;
    searchBmtc(start, destination);
  }
});
