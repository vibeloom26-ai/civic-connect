# Jurisdiction routing engine

Use the active approved dataset release at the instant of a confirmed submission. Match the point against municipality, ward, zone, category-linked service areas and officer coverage. ST_Covers includes edge points. Require exactly one valid candidate at each mandatory layer. Explicit service-area priority resolves only a documented ordered rule. A tie enters review. Eligible officers must be active, available, effective for the date and responsible for the matched service area. A substitute is considered when its primary is unavailable and must itself pass all eligibility checks.

The stored decision includes the point, source, matched IDs, release ID, category, rule, officer, outcome, timestamp and a failure reason. Decisions are append-only. An authorized correction makes a fresh decision from the corrected inputs and records both decisions. Transfers preserve original SLA dates and notify affected people. Staff can inspect the explanation within their permitted scope.

The routing engine never chooses the geographically nearest officer. It never infers a ward or department from a free-text landmark without an approved geocoding candidate and user confirmation.
