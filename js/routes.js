
/* =========================================================
   VRS ROUTE GUIDER
   BMTC journey planner
   ========================================================= */

const VRS_BMTC_API =
  "https://api.reclaim.city/transit/v1/plan";

document.addEventListener("DOMContentLoaded", () => {
  const panel = document.getElementById("bmtcResults");
  const results = document.getElementById("journeyResults");
  const summary = document.getElementById("journeySummary");
  const closeButton = document.getElementById("closeResults");

  if (!panel || !results) return;

  closeButton?.addEventListener("click", () => {
    panel.style.display = "none";
  });

  function makeElement(tag, className, text) {
    const node = document.createElement(tag);

    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;

    return node;
  }

  function showError(message) {
    results.replaceChildren(
      makeElement("div", "loading-message", message)
    );
  }

  function addLeg(card, leg) {
    if (leg.role === "change") {
      card.appendChild(
        makeElement(
          "div",
          "transfer-label",
          "↔ Change bus · Walk " +
          (leg.walk_min ?? 0) +
          " min" +
          (leg.walk_m ? " (" + leg.walk_m + " m)" : "")
        )
      );
      return;
    }

    if (!leg.bus) return;

    const box = makeElement("div", "journey-leg");

    box.appendChild(
      makeElement("span", "bus-number", "🚌 " + leg.bus)
    );

    box.appendChild(
      makeElement(
        "div",
        "leg-line",
        "Towards: " + (leg.towards || "Not available")
      )
    );

    box.appendChild(
      makeElement(
        "div",
        "leg-line",
        "Board: " + (leg.board || "Not available") +
        (leg.board_at ? " · " + leg.board_at : "")
      )
    );

    box.appendChild(
      makeElement(
        "div",
        "leg-line",
        "Get down: " + (leg.alight || "Not available") +
        (leg.arrive_at ? " · " + leg.arrive_at : "")
      )
    );

    if (leg.stops !== undefined) {
      box.appendChild(
        makeElement(
          "div",
          "leg-frequency",
          leg.stops + " stops"
        )
      );
    }

    if (leg.every_min) {
      box.appendChild(
        makeElement(
          "div",
          "leg-frequency",
          "Timetable frequency: every " + leg.every_min + " min"
        )
      );
    }

    if (Array.isArray(leg.other_routes_same_stretch) &&
        leg.other_routes_same_stretch.length) {
      box.appendChild(
        makeElement(
          "div",
          "leg-frequency",
          "Other routes: " + leg.other_routes_same_stretch.join(", ")
        )
      );
    }

    if (leg.map) {
      const link = makeElement(
        "a",
        "route-map-link",
        "View bus route ↗"
      );

      link.href = leg.map;
      link.target = "_blank";
      link.rel = "noopener noreferrer";

      box.appendChild(link);
    }

    card.appendChild(box);
  }

  function showJourneys(data) {
    results.replaceChildren();

    if (summary) {
      summary.textContent =
        (data.from?.name || "Start") +
        " → " +
        (data.to?.name || "Destination");
    }

    const options = Array.isArray(data.options)
      ? data.options
      : [];

    if (!options.length) {
      showError("No BMTC journeys were found for these locations.");
      return;
    }

    options.forEach((option, index) => {
      const best = option.label === "Best" || index === 0;

      const card = makeElement(
        "article",
        "journey-card" + (best ? " best" : "")
      );

      const top = makeElement("div", "journey-card-top");

      top.appendChild(
        makeElement(
          "span",
          "journey-tag",
          best ? "★ BEST JOURNEY" : "ALTERNATIVE " + index
        )
      );

      top.appendChild(
        makeElement(
          "span",
          "journey-duration",
          (option.total_min ?? "--") + " min"
        )
      );

      card.appendChild(top);

      card.appendChild(
        makeElement(
          "div",
          "journey-time",
          (option.leave || "--:--") +
          " → " +
          (option.arrive || "--:--")
        )
      );

      card.appendChild(
        makeElement(
          "div",
          "journey-meta",
          (option.changes ?? 0) +
          " changes · " +
          (option.walk_min ?? 0) +
          " min walking · " +
          (option.ride_min ?? "--") +
          " min riding"
        )
      );

      if (Array.isArray(option.legs)) {
        option.legs.forEach(leg => addLeg(card, leg));
      }

      results.appendChild(card);
    });
  }

  async function searchBmtc() {
    const journey = getVrsJourney();

    if (!journey.start || !journey.destination) {
      showError("Go back to the home page and enter your locations.");
      return;
    }

    if (summary) {
      summary.textContent =
        journey.start + " → " + journey.destination;
    }

    showError("Searching available BMTC journeys...");

    const params = new URLSearchParams({
      system: "bmtc",
      from: journey.start,
      to: journey.destination
    });

    try {
      const response = await fetch(
        VRS_BMTC_API + "?" + params.toString()
      );

      const data = await response.json();

      if (!response.ok || data.error) {
        throw new Error(
          data.error || "BMTC service returned " + response.status
        );
      }

      showJourneys(data);

    } catch (error) {
      console.error("VRS BMTC planner error:", error);

      showError(
        "Could not load BMTC journeys. " +
        error.message +
        " Please try again."
      );
    }
  }

  searchBmtc();
});
