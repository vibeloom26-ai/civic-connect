CREATE TABLE geo_releases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 version text NOT NULL UNIQUE,
 source text NOT NULL,
 source_kind text NOT NULL CHECK(source_kind IN ('synthetic','official')),
 format text NOT NULL CHECK(format IN ('geojson','csv','converted_kml','converted_shapefile')),
 checksum char(64) NOT NULL,
 effective_from date NOT NULL,
 imported_at timestamptz NOT NULL DEFAULT now(),
 imported_by uuid REFERENCES users,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','active','retired')),
 approved_by uuid REFERENCES users,
 activated_at timestamptz
);
CREATE UNIQUE INDEX single_active_geo_release ON geo_releases(status) WHERE status='active';
CREATE TABLE geo_features (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 release_id uuid NOT NULL REFERENCES geo_releases,
 kind text NOT NULL CHECK(kind IN ('municipality','zone','ward','locality','service_area')),
 external_id text NOT NULL,
 label text NOT NULL,
 geometry geometry(MultiPolygon,4326) NOT NULL,
 ward_id uuid REFERENCES wards,
 department_id uuid REFERENCES departments,
 category_id uuid REFERENCES grievance_categories,
 priority integer NOT NULL DEFAULT 0,
 effective_from date NOT NULL,
 effective_until date,
 properties jsonb NOT NULL DEFAULT '{}',
 UNIQUE(release_id,kind,external_id),
 CHECK(ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry)),
 CHECK(effective_until IS NULL OR effective_until>=effective_from)
);
CREATE INDEX geo_features_gist ON geo_features USING gist(geometry);
CREATE INDEX geo_features_release ON geo_features(release_id,kind,department_id,category_id);
CREATE TABLE geo_import_reviews(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 release_id uuid REFERENCES geo_releases,
 decision text NOT NULL CHECK(decision IN ('preview','approve','activate','rollback','reject')),
 actor_id uuid NOT NULL REFERENCES users,
 details jsonb NOT NULL DEFAULT '{}',
 at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE grievance_locations ADD COLUMN source text NOT NULL DEFAULT 'manual' CHECK(source IN ('manual','gps','search','pin','phone')),
 ADD COLUMN release_id uuid REFERENCES geo_releases,
 ADD COLUMN accuracy_m double precision CHECK(accuracy_m IS NULL OR accuracy_m BETWEEN 0 AND 100000),
 ADD COLUMN confirmed boolean NOT NULL DEFAULT true;
CREATE INDEX grievance_point_gist ON grievance_locations USING gist(point);
CREATE TABLE geo_decisions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 case_id uuid REFERENCES grievances,
 release_id uuid REFERENCES geo_releases,
 category_id uuid REFERENCES grievance_categories,
 longitude double precision,
 latitude double precision,
 source text NOT NULL,
 ward_feature_id uuid REFERENCES geo_features,
 zone_feature_id uuid REFERENCES geo_features,
 service_feature_id uuid REFERENCES geo_features,
 department_id uuid REFERENCES departments,
 officer_id uuid REFERENCES users,
 rule_id uuid REFERENCES routing_rules,
 outcome text NOT NULL CHECK(outcome IN ('assigned','review')),
 reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX geo_decision_case ON geo_decisions(case_id,created_at);
CREATE TABLE location_corrections(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 case_id uuid NOT NULL REFERENCES grievances,
 actor_id uuid NOT NULL REFERENCES users,
 reason text NOT NULL,
 old_point geometry(Point,4326),
 new_point geometry(Point,4326),
 old_landmark text NOT NULL,
 new_landmark text NOT NULL,
 old_release_id uuid REFERENCES geo_releases,
 new_release_id uuid REFERENCES geo_releases,
 approved_assignment boolean NOT NULL,
 decision_id uuid REFERENCES geo_decisions,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE geo_duplicate_suggestions(
 case_id uuid NOT NULL REFERENCES grievances,
 candidate_id uuid NOT NULL REFERENCES grievances,
 distance_m double precision NOT NULL,
 reason text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected')),
 reviewed_by uuid REFERENCES users,
 reviewed_at timestamptz,
 PRIMARY KEY(case_id,candidate_id),
 CHECK(case_id<>candidate_id)
);
CREATE TABLE geo_follows(
 user_id uuid NOT NULL REFERENCES users,
 case_id uuid NOT NULL REFERENCES grievances,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,case_id)
);
ALTER TABLE grievance_categories ADD COLUMN duplicate_radius_m integer NOT NULL DEFAULT 150 CHECK(duplicate_radius_m BETWEEN 10 AND 5000),
 ADD COLUMN duplicate_window_hours integer NOT NULL DEFAULT 72 CHECK(duplicate_window_hours BETWEEN 1 AND 720);
ALTER TABLE routing_rules ADD COLUMN service_feature_id uuid REFERENCES geo_features,
 ADD COLUMN priority integer NOT NULL DEFAULT 0;
GRANT SELECT,INSERT,UPDATE ON geo_releases,geo_features,geo_import_reviews,geo_duplicate_suggestions,geo_follows TO civic_app;
GRANT SELECT,INSERT ON geo_decisions,location_corrections TO civic_app;
GRANT UPDATE ON grievance_locations TO civic_app;
GRANT DELETE ON geo_follows TO civic_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO civic_app;
