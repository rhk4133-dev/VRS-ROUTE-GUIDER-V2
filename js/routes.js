
/*
 VRS ROUTE MODULE

 Planned features:
 1. Load Bengaluru BMTC GTFS data.
 2. Read routes.txt.
 3. Read stops.txt.
 4. Read trips.txt.
 5. Read shapes.txt.
 6. Draw bus routes.
 7. Display bus stop markers.
 8. Show route details when selected.
*/

const VRS_ROUTES = {
  city: "Bengaluru",
  feed: "https://maps.reclaim.city/gtfs/bengaluru.zip",
  loaded: false
};

console.log("VRS route module ready.");
