(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const startInput = $("startStop");
  const endInput = $("endStop");
  const startSuggestions = $("startSuggestions");
  const endSuggestions = $("endSuggestions");
  const resultsSection = $("resultsSection");
  const resultsList = $("resultsList");
  const resultCount = $("resultCount");
  const journeySummary = $("journeySummary");
  const dataNotice = $("dataNotice");

  let stops = [];
  let routes = [];
  let selectedStart = null;
  let selectedEnd = null;

  const clean = (value) => String(value ?? "").trim();
  const norm = (value) => clean(value).toLocaleLowerCase("en-IN").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  function getStopId(stop) {
    return clean(stop.id ?? stop.stop_id ?? stop.stopId ?? stop.code);
  }
  function getStopName(stop) {
    return clean(stop.name ?? stop.stop_name ?? stop.stopName ?? stop.title);
  }
  function getRouteId(route) {
    return clean(route.id ?? route.route_id ?? route.routeId ?? route.number ?? route.route_number);
  }
  function getRouteLabel(route) {
    return clean(route.number ?? route.route_number ?? route.routeNo ?? route.name ?? route.short_name ?? route.id ?? "BMTC");
  }
  function getRouteStopIds(route) {
    const raw = route.stopIds ?? route.stop_ids ?? route.stops ?? route.stopSequence ?? route.stop_sequence ?? [];
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => {
      if (typeof item === "string" || typeof item === "number") return String(item);
      return clean(item?.stopId ?? item?.stop_id ?? item?.id);
    }).filter(Boolean);
  }

  async function loadDataset() {
    const candidates = ["bmtc-data.json", "bmtc-data.json.gz"];
    let lastError = null;
    for (const filename of candidates) {
      try {
        const response = await fetch(filename, { cache: "no-store" });
        if (!response.ok) throw new Error(`${filename}: HTTP ${response.status}`);
        let data;
        if (filename.endsWith(".gz")) {
          if (!("DecompressionStream" in window)) throw new Error("This browser cannot decompress gzip data. Upload bmtc-data.json instead.");
          const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
          data = JSON.parse(await new Response(stream).text());
        } else {
          data = await response.json();
        }
        if (!Array.isArray(data.stops) || !Array.isArray(data.routes)) {
          throw new Error("Dataset must contain 'stops' and 'routes' arrays.");
        }
        stops = data.stops.map((s) => ({
          id: getStopId(s),
          name: getStopName(s)
        })).filter((s) => s.id && s.name);

        routes = data.routes.map((r) => ({
          id: getRouteId(r),
          label: getRouteLabel(r),
          stopIds: getRouteStopIds(r)
        })).filter((r) => r.stopIds.length >= 2);

        if (!stops.length || !routes.length) throw new Error("Dataset loaded, but it contains no usable stops or routes.");
        dataNotice.hidden = true;
        return;
      } catch (error) {
        lastError = error;
      }
    }
    dataNotice.hidden = false;
    const paragraph = dataNotice.querySelector("p");
    paragraph.textContent = `${lastError?.message || "BMTC dataset could not be loaded."} Add a valid bmtc-data.json file to the repository.`;
  }

  function showSuggestions(query, container, inputKind) {
    container.replaceChildren();
    const q = norm(query);
    if (!q || !stops.length) return;
    const matches = stops
      .filter((stop) => norm(stop.name).includes(q))
      .sort((a, b) => {
        const aStarts = norm(a.name).startsWith(q) ? 0 : 1;
        const bStarts = norm(b.name).startsWith(q) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name);
      })
      .slice(0, 8);

    matches.forEach((stop) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "suggestion";
      button.setAttribute("role", "option");
      button.innerHTML = `<span>${escapeHtml(stop.name)}</span><small>Bengaluru BMTC stop</small>`;
      button.addEventListener("click", () => {
        if (inputKind === "start") {
          selectedStart = stop;
          startInput.value = stop.name;
        } else {
          selectedEnd = stop;
          endInput.value = stop.name;
        }
        container.replaceChildren();
        updateClearButtons();
      });
      container.appendChild(button);
    });
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function updateClearButtons() {
    $("clearStart").hidden = !startInput.value;
    $("clearEnd").hidden = !endInput.value;
  }

  function findDirect(startId, endId) {
    const found = [];
    routes.forEach((route) => {
      const from = route.stopIds.indexOf(startId);
      const to = route.stopIds.indexOf(endId);
      if (from !== -1 && to > from) {
        found.push({ type: "direct", label: route.label, legs: [{ route, from, to }] });
      }
    });
    return found;
  }

  function findOneTransfer(startId, endId, directRouteIds) {
    const found = [];
    const maxResults = 30;
    const routeA = routes.filter((r) => r.stopIds.includes(startId));
    const routeB = routes.filter((r) => r.stopIds.includes(endId));

    for (const a of routeA) {
      const startIndex = a.stopIds.indexOf(startId);
      for (const b of routeB) {
        if (a.id === b.id || directRouteIds.has(a.id) && directRouteIds.has(b.id)) continue;
        const endIndex = b.stopIds.indexOf(endId);
        const commonStops = new Map();
        b.stopIds.forEach((id, index) => {
          if (index < endIndex && !commonStops.has(id)) commonStops.set(id, index);
        });
        for (let i = startIndex + 1; i < a.stopIds.length; i++) {
          const transferId = a.stopIds[i];
          if (!commonStops.has(transferId)) continue;
          const secondIndex = commonStops.get(transferId);
          const firstLeg = { route: a, from: startIndex, to: i };
          const secondLeg = { route: b, from: secondIndex, to: endIndex };
          found.push({ type: "transfer", label: `${a.label} + ${b.label}`, legs: [firstLeg, secondLeg], transferId });
          if (found.length >= maxResults) return found;
          break;
        }
      }
    }
    return found;
  }

  function stopName(id) {
    return stops.find((s) => s.id === id)?.name || id;
  }

  function renderRoute(result) {
    const card = document.createElement("article");
    card.className = "route-card";
    const top = document.createElement("div");
    top.className = "route-top";
    const left = document.createElement("div");
    const number = document.createElement("div");
    number.className = "route-number";
    number.textContent = result.label;
    const meta = document.createElement("div");
    meta.className = "route-meta";
    meta.textContent = result.type === "direct" ? "No bus change" : "One bus change";
    left.append(number, meta);
    const type = document.createElement("span");
    type.className = "route-type";
    type.textContent = result.type === "direct" ? "DIRECT" : "1 TRANSFER";
    top.append(left, type);
    card.appendChild(top);

    result.legs.forEach((leg, index) => {
      const list = document.createElement("div");
      list.className = "route-stops";
      const first = document.createElement("div");
      first.className = "route-stop endpoint";
      first.textContent = stopName(leg.route.stopIds[leg.from]);
      const last = document.createElement("div");
      last.className = "route-stop endpoint";
      last.textContent = stopName(leg.route.stopIds[leg.to]);
      list.append(first, last);
      card.appendChild(list);
      if (index === 0 && result.type === "transfer") {
        const transfer = document.createElement("div");
        transfer.className = "transfer-note";
        transfer.textContent = `Change buses at ${stopName(result.transferId)}`;
        card.appendChild(transfer);
      }
    });
    return card;
  }

  function searchRoutes() {
    if (!selectedStart || !selectedEnd) {
      alert("Please choose both starting and destination stops from the suggestions.");
      return;
    }
    if (selectedStart.id === selectedEnd.id) {
      alert("Starting stop and destination cannot be the same.");
      return;
    }

    const direct = findDirect(selectedStart.id, selectedEnd.id);
    const directIds = new Set(direct.flatMap((r) => r.legs.map((leg) => leg.route.id)));
    const transfers = findOneTransfer(selectedStart.id, selectedEnd.id, directIds);
    const all = [...direct, ...transfers];

    resultsSection.hidden = false;
    resultCount.textContent = `${all.length} option${all.length === 1 ? "" : "s"}`;
    journeySummary.innerHTML = `<strong>${escapeHtml(selectedStart.name)}</strong><span>→</span><strong>${escapeHtml(selectedEnd.name)}</strong>`;
    resultsList.replaceChildren();

    if (!all.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No matching direct or one-transfer route was found in the loaded dataset. This does not mean no BMTC service exists; check that your route dataset is complete and up to date.";
      resultsList.appendChild(empty);
    } else {
      all.forEach((route) => resultsList.appendChild(renderRoute(route)));
    }
    resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  startInput.addEventListener("input", () => {
    selectedStart = null;
    showSuggestions(startInput.value, startSuggestions, "start");
    updateClearButtons();
  });
  endInput.addEventListener("input", () => {
    selectedEnd = null;
    showSuggestions(endInput.value, endSuggestions, "end");
    updateClearButtons();
  });
  $("clearStart").addEventListener("click", () => {
    startInput.value = ""; selectedStart = null; startSuggestions.replaceChildren(); updateClearButtons(); startInput.focus();
  });
  $("clearEnd").addEventListener("click", () => {
    endInput.value = ""; selectedEnd = null; endSuggestions.replaceChildren(); updateClearButtons(); endInput.focus();
  });
  $("searchBtn").addEventListener("click", searchRoutes);
  document.addEventListener("click", (event) => {
    if (!startSuggestions.contains(event.target) && event.target !== startInput) startSuggestions.replaceChildren();
    if (!endSuggestions.contains(event.target) && event.target !== endInput) endSuggestions.replaceChildren();
  });

  loadDataset();
})();
