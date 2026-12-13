ALTER TABLE geo_releases ADD COLUMN approval_reference text;
CREATE INDEX grievance_location_release ON grievance_locations(release_id);
CREATE INDEX geo_duplicate_review ON geo_duplicate_suggestions(status);
