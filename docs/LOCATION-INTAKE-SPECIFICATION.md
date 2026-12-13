# Location intake specification

The map opens at a synthetic training location or the last draft pin. Moving the map changes the proposed issue point under a fixed centre pin. Wait for movement to settle before reverse lookup. A new search cancels the previous request. Search returns candidate labels and coordinates. Current location requires foreground permission and a user action. An accuracy value above the configured threshold asks the user to adjust the pin. Permission denial and GPS timeout leave manual selection usable.

Confirmation sends longitude, latitude, source and an optional landmark. The API validates longitude in [-180,180], latitude in [-90,90], finite values, and the explicit confirmation flag. A point outside the configured municipality or on an ambiguous ward edge can still create a grievance for review. A point from a call may remain provisional with an address and no fabricated coordinate.

Location revision requires an authorized actor and reason. The old and new values, routing preview, accepted assignment change and unchanged original SLA dates are recorded. Errors display a retry path without clearing the draft.
