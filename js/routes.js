
/* VRS ROUTE GUIDER - BMTC JOURNEY PLANNER */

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

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function message(text) {
    results.replaceChildren(el("div", "loading-message", text));
  }

  function addLeg(card, leg) {
    if (leg.role === "change") {
      card.appendChild(
        el(
          "div",
          "transfer-label",
          "↔ Change bus · Walk " + (leg.walk_min ?? 0) + " min"
        )
      );
      return;
    }

    if (!leg.bus) return;

    const box = el("div", "journey-leg");

    box.appendChild(
      el("span", "bus-number", "🚌 " + leg.bus)
    );

    box.appendChild(
      el("div", "leg-line", "Towards: " + (leg.towards || "Not available"))
    );

    box.appendChild(
      el(
        "div",
        "leg-line",
        "Board: " + (leg.board || "Not available") +
        (leg.board_at ? " · " + leg.board_at : "")
      )
    );

    box.appendChild(
      el(
        "div",
        "leg-line",
        "Get down: " + (leg.alight || "Not available") +
        (leg.arrive_at ? " · " + leg.arrive_at : "")
      )
    );

    if (leg.stops !== undefined) {
      box.appendChild(el("div", "leg-frequency", leg.stops + " stops"));
    }

    if (leg.every_min) {
      box.appendChild(
        el("div", "leg-frequency", "Every " + leg.every_min + " min (timetable)")
      );
    }

    if (leg.map) {
      const link = el("a", "route-map-link", "View bus route ↗");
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
      message("No BMTC journeys found.");
      return;
    }

    options.forEach((option, index) => {
      const best = option.label === "Best" || index === 0;

      const card = el(
        "article",
        "journey-card" + (best ? " best" : "")
      );

      const top = el("div", "journey-card-top");

      top.appendChild(
        el("span", "journey-tag", best ? "★ BEST JOURNEY" : "ALTERNATIVE " + index)
      );

      top.appendChild(
        el("span", "journey-duration", (option.total_min ?? "--") + " min")
      );

      card.appendChild(top);

      card.appendChild(
        el(
          "div",
          "journey-time",
          (option.leave || "--:--") + " → " + (option.arrive || "--:--")
        )
      );

      card.appendChild(
        el(
          "div",
          "journey-meta",
          (option.changes ?? 0) + " changes · " +
          (option.walk_min ?? 0) + " min walking · " +
          (option.ride_min ?? "--") + " min riding"
        )
      );

      (option.legs || []).forEach(leg => addLeg(card, leg));

      results.appendChild(card);
    });

    // Start live bus tracking for the routes in these options.
    if (typeof startVrsLiveBuses === "function") {
      startVrsLiveBuses(options);
    }
  }

  async function searchBmtc() {
    const journey = getVrsJourney();

    if (!journey.start || !journey.destination) {
      message("Return to the home page and enter your locations.");
      return;
    }

    if (summary) {
      summary.textContent =
        journey.start + " → " + journey.destination;
    }

    message("Finding BMTC journeys...");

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
        throw new Error(data.error || "BMTC service error.");
      }

      showJourneys(data);

    } catch (error) {
      console.error("VRS BMTC planner:", error);
      message("Could not load BMTC journeys: " + error.message);
    }
  }

  searchBmtc();
});
