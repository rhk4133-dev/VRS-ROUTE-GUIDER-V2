# VRS-ROUTE-GUIDER-V2

Passenger-only Bengaluru BMTC route finder starter.

## Features in this first version
- Minimal, responsive passenger search page.
- Bengaluru BMTC stop autocomplete based on the supplied dataset.
- Direct route search.
- One-transfer route search.
- No fabricated routes or live bus coordinates.

## GitHub Pages setup
1. Create a public repository named `VRS-ROUTE-GUIDER-V2`.
2. Upload `index.html`, `style.css`, `app.js`, and `bmtc-data.example.json`.
3. Rename `bmtc-data.example.json` to `bmtc-data.json` (or upload your verified dataset with that name).
4. In GitHub, open **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Select **main** and **/(root)**, then Save.
7. Wait for GitHub Pages to publish the site.

## Dataset format expected by this starter

Use a JSON file named `bmtc-data.json`:

```json
{
  "stops": [
    { "id": "STOP_001", "name": "Example Stop A" },
    { "id": "STOP_002", "name": "Example Stop B" }
  ],
  "routes": [
    {
      "id": "ROUTE_001",
      "number": "Example route number",
      "stopIds": ["STOP_001", "STOP_002"]
    }
  ]
}
```

The example above only documents the data format. Do not use invented example stops/routes as real BMTC data. Stop IDs in `routes[].stopIds` must match IDs in `stops[].id`, and the order must follow the bus route.

The app also attempts to load `bmtc-data.json.gz` if the uncompressed JSON file is unavailable. Gzip loading requires a modern browser with `DecompressionStream`.

## Important limitations
- Route results depend entirely on the accuracy and completeness of the dataset.
- The first version finds direct routes and routes requiring one bus change.
- It does not yet provide live GPS, bus arrival predictions, fares, service calendars, or multi-transfer journeys.
- Real live tracking requires a reliable, authorized BMTC vehicle-position data source. A route dataset alone cannot provide current bus locations.
- Do not put private API keys or credentials in this public repository.
