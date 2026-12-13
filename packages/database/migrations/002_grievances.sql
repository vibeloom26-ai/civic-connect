CREATE TABLE citizen_profiles (
 user_id uuid PRIMARY KEY REFERENCES users, preferred_language text NOT NULL CHECK(preferred_language IN ('en','te','hi')),
 consent boolean NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE citizen_consents (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id uuid NOT NULL REFERENCES users,accepted boolean NOT NULL,version text NOT NULL DEFAULT 'prototype-1',at timestamptz NOT NULL DEFAULT now());
CREATE TABLE otp_challenges(id uuid PRIMARY KEY, subject text NOT NULL, proof text NOT NULL, attempts int NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),expires_at timestamptz NOT NULL,consumed boolean NOT NULL DEFAULT false);
CREATE INDEX otp_subject_idx ON otp_challenges(subject,expires_at);
CREATE FUNCTION enroll_synthetic_citizen(identity_subject text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE uid uuid;
BEGIN
 IF identity_subject !~ '^demo:phone:[a-f0-9]{64}$' THEN RAISE EXCEPTION 'invalid identity'; END IF;
 INSERT INTO users(subject,synthetic) VALUES(identity_subject,true) ON CONFLICT(subject) DO NOTHING;
 SELECT id INTO STRICT uid FROM users WHERE subject=identity_subject AND synthetic AND active;
 INSERT INTO user_roles(user_id,role) VALUES(uid,'citizen') ON CONFLICT DO NOTHING;
 RETURN uid;
END $$;
REVOKE ALL ON FUNCTION enroll_synthetic_citizen(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION enroll_synthetic_citizen(text) TO civic_app;

ALTER TABLE departments ADD COLUMN parent_id uuid REFERENCES departments, ADD COLUMN active boolean NOT NULL DEFAULT true, ADD CHECK(id IS DISTINCT FROM parent_id);
ALTER TABLE officer_profiles ADD COLUMN display_name text NOT NULL DEFAULT 'Example officer', ADD COLUMN available boolean NOT NULL DEFAULT true, ADD COLUMN substitute_id uuid REFERENCES officer_profiles(user_id), ADD COLUMN responsibility text NOT NULL DEFAULT '', ADD CHECK(user_id IS DISTINCT FROM substitute_id);
CREATE TABLE sla_policies(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,ack_hours integer NOT NULL CHECK(ack_hours BETWEEN 1 AND 8760),investigation_hours integer NOT NULL CHECK(investigation_hours >= ack_hours AND investigation_hours<=8760),resolution_hours integer NOT NULL CHECK(resolution_hours>=investigation_hours AND resolution_hours<=8760),reminder_minutes integer NOT NULL CHECK(reminder_minutes BETWEEN 1 AND 525600),escalation_role text NOT NULL REFERENCES roles,second_role text NOT NULL REFERENCES roles,second_after_hours integer NOT NULL CHECK(second_after_hours BETWEEN 1 AND 8760),allow_pause boolean NOT NULL DEFAULT false,synthetic boolean NOT NULL);
CREATE TABLE grievance_categories(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL UNIQUE,parent_id uuid REFERENCES grievance_categories,active boolean NOT NULL DEFAULT true,policy_id uuid REFERENCES sla_policies,priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','high')),CHECK(id IS DISTINCT FROM parent_id));
CREATE TABLE routing_rules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),category_id uuid NOT NULL REFERENCES grievance_categories,ward_id uuid NOT NULL REFERENCES wards,department_id uuid NOT NULL REFERENCES departments,preferred_officer uuid REFERENCES officer_profiles,active boolean NOT NULL DEFAULT true);
CREATE INDEX rule_lookup ON routing_rules(category_id,ward_id) WHERE active;
CREATE TYPE grievance_state AS ENUM ('submitted','under_review','assigned','acknowledged','under_investigation','in_progress','awaiting_resources','transferred','resolution_submitted','awaiting_verification','closed','reopened','outside_jurisdiction');
CREATE TABLE grievances(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),ticket_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE,citizen_id uuid NOT NULL REFERENCES users,category_id uuid NOT NULL REFERENCES grievance_categories,ward_id uuid REFERENCES wards,department_id uuid REFERENCES departments,officer_id uuid REFERENCES officer_profiles,title text NOT NULL CHECK(length(title) BETWEEN 3 AND 120),description text NOT NULL CHECK(length(description) BETWEEN 8 AND 3000),category_note text NOT NULL DEFAULT '',sensitive boolean NOT NULL DEFAULT false,synthetic boolean NOT NULL,priority text NOT NULL CHECK(priority IN ('normal','high')),state grievance_state NOT NULL DEFAULT 'submitted',verification text CHECK(verification IN ('citizen','administrative')),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),revision int NOT NULL DEFAULT 1);
CREATE INDEX grievance_owner ON grievances(citizen_id,created_at DESC);
CREATE INDEX grievance_queue ON grievances(ward_id,department_id,officer_id,state);
CREATE TABLE grievance_locations(case_id uuid PRIMARY KEY REFERENCES grievances,landmark text NOT NULL CHECK(length(landmark) BETWEEN 3 AND 300),point geometry(Point,4326));
CREATE TABLE case_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,case_id uuid NOT NULL REFERENCES grievances,actor_id uuid REFERENCES users,kind text NOT NULL,from_state grievance_state,to_state grievance_state,note text NOT NULL DEFAULT '',visibility text NOT NULL CHECK(visibility IN ('citizen','internal')),created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX case_timeline ON case_events(case_id,id);
CREATE TABLE case_assignments(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,case_id uuid NOT NULL REFERENCES grievances,old_officer uuid REFERENCES users,new_officer uuid NOT NULL REFERENCES users,old_department uuid REFERENCES departments,new_department uuid NOT NULL REFERENCES departments,ward_id uuid NOT NULL REFERENCES wards,actor_id uuid NOT NULL REFERENCES users,reason text NOT NULL,at timestamptz NOT NULL DEFAULT now());
CREATE TABLE case_participants(case_id uuid REFERENCES grievances,department_id uuid REFERENCES departments,PRIMARY KEY(case_id,department_id));
CREATE TABLE case_media(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id bigint NOT NULL REFERENCES case_events,media_type text NOT NULL CHECK(media_type IN ('image/png','image/jpeg','video/mp4')),bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 1 AND 3145728));
CREATE INDEX media_event ON case_media(event_id);
CREATE TABLE case_deadlines(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),case_id uuid NOT NULL REFERENCES grievances,milestone text NOT NULL CHECK(milestone IN ('acknowledgement','investigation','resolution')),initial_due timestamptz NOT NULL,due_at timestamptz NOT NULL,completed_at timestamptz,paused_at timestamptz,reminder_minutes int NOT NULL,escalation_role text NOT NULL REFERENCES roles,second_role text NOT NULL REFERENCES roles,second_after_hours int NOT NULL,allow_pause boolean NOT NULL,cycle int NOT NULL DEFAULT 1,UNIQUE(case_id,milestone,cycle));
CREATE INDEX active_deadlines ON case_deadlines(due_at) WHERE completed_at IS NULL;
CREATE TABLE deadline_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),deadline_id uuid NOT NULL REFERENCES case_deadlines,stage text NOT NULL CHECK(stage IN ('reminder','escalation','second_escalation')),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(deadline_id,stage));
CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users,case_id uuid NOT NULL REFERENCES grievances,kind text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),read_at timestamptz,delivered_at timestamptz);
CREATE INDEX recipient_inbox ON notifications(user_id,created_at DESC);
CREATE TABLE delivery_history(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,notification_id uuid NOT NULL REFERENCES notifications,channel text NOT NULL DEFAULT 'in_app',at timestamptz NOT NULL DEFAULT now(),outcome text NOT NULL);
CREATE TABLE shared_incidents(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE incident_members(case_id uuid PRIMARY KEY REFERENCES grievances,incident_id uuid NOT NULL REFERENCES shared_incidents);
CREATE TABLE publication_reviews(case_id uuid PRIMARY KEY REFERENCES grievances,eligible boolean NOT NULL DEFAULT false,review_status text NOT NULL DEFAULT 'private' CHECK(review_status IN ('private','pending','approved','retracted')),summary text,verification_source text,ward_id uuid REFERENCES wards,locality text,approved_media uuid[] NOT NULL DEFAULT '{}');
CREATE TABLE command_receipts(actor_id uuid REFERENCES users,key uuid NOT NULL,fingerprint text NOT NULL,result jsonb NOT NULL,PRIMARY KEY(actor_id,key));
ALTER TABLE audit_events ADD COLUMN case_id uuid REFERENCES grievances;
CREATE INDEX audit_by_case ON audit_events(case_id,occurred_at);

CREATE VIEW active_postings AS SELECT DISTINCT p.user_id,p.department_id,j.ward_id,p.available,p.substitute_id FROM officer_profiles p
 JOIN users u ON u.id=p.user_id AND u.active JOIN officer_jurisdictions j ON j.officer_id=p.user_id
 JOIN departments d ON d.id=p.department_id AND d.active
 JOIN user_roles r ON r.user_id=p.user_id AND r.role IN ('field_worker','department_officer') AND r.department_id=p.department_id AND (r.ward_id IS NULL OR r.ward_id=j.ward_id)
 WHERE current_date>=p.active_from AND (p.active_until IS NULL OR current_date<=p.active_until);
CREATE FUNCTION case_authority(g grievances,uid uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN g.citizen_id=uid THEN 'citizen'
 WHEN EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=uid AND r.role IN ('commissioner','department_head','ward_secretariat') AND (r.ward_id IS NULL OR r.ward_id=g.ward_id) AND (r.department_id IS NULL OR r.department_id=g.department_id)) THEN 'supervisor'
 WHEN g.officer_id=uid AND EXISTS(SELECT 1 FROM active_postings p WHERE p.user_id=uid AND p.department_id=g.department_id AND p.ward_id=g.ward_id AND p.available) THEN 'officer'
 WHEN EXISTS(SELECT 1 FROM case_participants cp JOIN user_roles r ON r.department_id=cp.department_id AND r.user_id=uid AND r.role='department_head' AND (r.ward_id IS NULL OR r.ward_id=g.ward_id) WHERE cp.case_id=g.id) THEN 'participant' END
$$;
GRANT SELECT,INSERT,UPDATE ON citizen_profiles,otp_challenges,grievance_categories,routing_rules,sla_policies,grievances,case_deadlines,notifications,publication_reviews TO civic_app;
GRANT SELECT,INSERT ON case_assignments,case_events,case_media,case_participants,deadline_events,delivery_history,shared_incidents,incident_members,command_receipts,citizen_consents,grievance_locations TO civic_app;
GRANT SELECT ON active_postings TO civic_app;
GRANT UPDATE,INSERT ON departments,officer_profiles,officer_jurisdictions TO civic_app;
GRANT DELETE ON officer_jurisdictions TO civic_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO civic_app;
CREATE FUNCTION configure_demo_posting(uid uuid,dept uuid,ward_ids uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM users WHERE id=uid AND synthetic AND subject LIKE 'demo:%') OR EXISTS(SELECT 1 FROM user_roles WHERE user_id=uid AND role NOT IN ('department_officer','field_worker')) THEN RAISE EXCEPTION 'ineligible demo officer'; END IF;
 DELETE FROM user_roles WHERE user_id=uid AND role IN ('department_officer','field_worker');
 INSERT INTO user_roles(user_id,role,department_id,ward_id) SELECT uid,'department_officer',dept,w FROM unnest(ward_ids) w;
END $$;
REVOKE ALL ON FUNCTION configure_demo_posting(uuid,uuid,uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION configure_demo_posting(uuid,uuid,uuid[]) TO civic_app;
