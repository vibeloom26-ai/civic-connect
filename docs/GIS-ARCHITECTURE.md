# GIS architecture

All exchanged coordinates use WGS84 longitude and latitude in EPSG:4326. PostGIS stores points and versioned Polygon or MultiPolygon boundaries. Distance uses the geography cast so thresholds are metres. GiST indexes support point, boundary and proximity queries.

The issue point belongs to a grievance. The resident’s device position is transient and never substitutes for a confirmed issue point. A revision records every explicit correction. A location snapshot stores the municipality, ward, zone, service area, dataset release and routing decision used at assignment time. Activating a new release does not rewrite existing snapshots.

The API validates the point and resolves matching active polygons with ST_Covers. Exactly one municipal boundary and one ward are required for automatic assignment. At a shared edge, both polygons cover the point, so the case enters review. Service areas can cross wards. A missing, conflicting or out of area result produces an explained review decision. Staff scope is checked before querying case markers or statistics.

The Expo SDK 58 client can render a native MapLibre picker in a development build. The web client uses MapLibre GL JS. Native MapLibre requires its Expo config plugin and a native build. Manual landmark entry remains available when a map or geocoder is unavailable. Map rendering and geocoding are separately configurable. The synthetic demonstration uses fixture landmarks. External services require selected terms, credentials and budget.

The system stores no background location trail. The confirmed issue point is stored on submission. Public coordinates are generalized and require explicit publication approval.
