CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL UNIQUE,
  synthetic boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE roles (code text PRIMARY KEY);
CREATE TABLE permissions (code text PRIMARY KEY);
CREATE TABLE role_permissions (
  role text REFERENCES roles, permission text REFERENCES permissions,
  PRIMARY KEY(role, permission)
);
CREATE TABLE departments (
  id uuid PRIMARY KEY, name text NOT NULL, source text NOT NULL,
  synthetic boolean NOT NULL
);
CREATE TABLE wards (
  id uuid PRIMARY KEY, name text NOT NULL, source text NOT NULL, version text NOT NULL,
  synthetic boolean NOT NULL, boundary geometry(MultiPolygon,4326) NOT NULL,
  CHECK (ST_IsValid(boundary) AND NOT ST_IsEmpty(boundary))
);
CREATE INDEX wards_boundary_idx ON wards USING gist(boundary);
CREATE TABLE user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users,
  role text NOT NULL REFERENCES roles, ward_id uuid REFERENCES wards,
  department_id uuid REFERENCES departments,
  UNIQUE NULLS NOT DISTINCT(user_id, role, ward_id, department_id),
  CHECK (role <> 'corporator' OR ward_id IS NOT NULL),
  CHECK (role NOT IN ('field_worker','department_officer','department_head') OR department_id IS NOT NULL),
  CHECK (role <> 'ward_secretariat' OR ward_id IS NOT NULL)
);
CREATE TABLE officer_profiles (
  user_id uuid PRIMARY KEY REFERENCES users, department_id uuid NOT NULL REFERENCES departments,
  active_from date NOT NULL, active_until date,
  CHECK (active_until IS NULL OR active_until >= active_from)
);
CREATE TABLE officer_jurisdictions (
  officer_id uuid REFERENCES officer_profiles, ward_id uuid REFERENCES wards,
  PRIMARY KEY(officer_id,ward_id)
);
CREATE TABLE sessions (
  token_hash char(64) PRIMARY KEY, user_id uuid NOT NULL REFERENCES users,
  provider text NOT NULL CHECK (provider IN ('development','official','citizen_otp')),
  mfa_verified boolean NOT NULL DEFAULT false, expires_at timestamptz NOT NULL,
  CHECK (provider <> 'development' OR NOT mfa_verified)
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid REFERENCES users, request_id uuid NOT NULL, action text NOT NULL
);
INSERT INTO roles VALUES ('citizen'),('field_worker'),('department_officer'),('department_head'),('ward_secretariat'),('corporator'),('mayor'),('commissioner'),('technical_admin');
INSERT INTO permissions VALUES ('directory.read');
INSERT INTO role_permissions VALUES ('corporator','directory.read'),('department_officer','directory.read');
GRANT SELECT ON users, roles, permissions, role_permissions, departments, wards, user_roles, officer_profiles, officer_jurisdictions TO civic_app;
GRANT SELECT, INSERT, DELETE ON sessions TO civic_app;
GRANT INSERT ON audit_events TO civic_app;
