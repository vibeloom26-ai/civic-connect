-- All reference codes, policy intervals and cases below are proposed synthetic fixtures.
INSERT INTO users(id,subject,synthetic) VALUES
('30000000-0000-4000-8000-000000000004','demo:manager',true),
('30000000-0000-4000-8000-000000000005','demo:technician',true),
('30000000-0000-4000-8000-000000000006','demo:backup',true),
('30000000-0000-4000-8000-000000000007','demo:coordinator',true),
('30000000-0000-4000-8000-000000000008','demo:clerk',true) ON CONFLICT DO NOTHING;
INSERT INTO user_roles(user_id,role,ward_id,department_id) VALUES
('30000000-0000-4000-8000-000000000004','department_head','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
('30000000-0000-4000-8000-000000000005','technical_admin',NULL,NULL),
('30000000-0000-4000-8000-000000000006','department_officer','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
('30000000-0000-4000-8000-000000000007','commissioner',NULL,NULL),
('30000000-0000-4000-8000-000000000008','ward_secretariat','10000000-0000-4000-8000-000000000001',NULL) ON CONFLICT DO NOTHING;
INSERT INTO officer_profiles(user_id,department_id,active_from,display_name) VALUES('30000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001','2025-01-01','Example relief officer') ON CONFLICT DO NOTHING;
INSERT INTO officer_jurisdictions VALUES('30000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001') ON CONFLICT DO NOTHING;
INSERT INTO sla_policies(id,name,ack_hours,investigation_hours,resolution_hours,reminder_minutes,escalation_role,second_role,second_after_hours,allow_pause,synthetic)
VALUES('40000000-0000-4000-8000-000000000001','Synthetic pilot timings',2,6,24,30,'department_head','commissioner',12,true,true) ON CONFLICT DO NOTHING;
INSERT INTO grievance_categories(id,name,policy_id) SELECT ('50000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,n,'40000000-0000-4000-8000-000000000001'::uuid FROM unnest(ARRAY['Sanitation','Garbage collection','Drainage','Water supply','Roads and infrastructure','Streetlights','Public health','Environment','Municipal revenue','Town planning','Government service assistance','Other civic grievances']) WITH ORDINALITY x(n,i) ON CONFLICT DO NOTHING;
INSERT INTO routing_rules(id,category_id,ward_id,department_id,preferred_officer) VALUES('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003') ON CONFLICT DO NOTHING;
INSERT INTO citizen_profiles(user_id,preferred_language,consent) VALUES('30000000-0000-4000-8000-000000000001','en',true) ON CONFLICT DO NOTHING;
DO $$ DECLARE gid uuid; actor uuid:='30000000-0000-4000-8000-000000000001'; officer uuid:='30000000-0000-4000-8000-000000000003'; dept uuid:='20000000-0000-4000-8000-000000000001'; ward uuid:='10000000-0000-4000-8000-000000000001'; eid bigint;
BEGIN
 FOR i IN 1..2 LOOP
 gid:=('70000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid;
 IF EXISTS(SELECT 1 FROM grievances WHERE id=gid) THEN CONTINUE; END IF;
 INSERT INTO grievances(id,citizen_id,category_id,ward_id,department_id,officer_id,title,description,synthetic,priority,state,created_at)
 VALUES(gid,actor,'50000000-0000-4000-8000-000000000003',ward,dept,officer,CASE i WHEN 1 THEN 'Synthetic drain inspection' ELSE 'Synthetic drain repair' END,'Example report for the local demonstration.',true,'normal',CASE i WHEN 1 THEN 'assigned' ELSE 'awaiting_verification' END::grievance_state,now()-interval '2 days');
 INSERT INTO grievance_locations VALUES(gid,'Example lane, training site',NULL);
 INSERT INTO case_assignments(case_id,new_officer,new_department,ward_id,actor_id,reason) VALUES(gid,officer,dept,ward,actor,'Synthetic routing fixture');
 INSERT INTO case_events(case_id,actor_id,kind,to_state,visibility) VALUES(gid,actor,'registered','submitted','citizen'),(gid,officer,'assigned','assigned','citizen');
 IF i=1 THEN
 INSERT INTO case_deadlines(case_id,milestone,initial_due,due_at,reminder_minutes,escalation_role,second_role,second_after_hours,allow_pause) VALUES(gid,'acknowledgement',now()-interval '1 day',now()-interval '1 day',30,'department_head','commissioner',12,true);
 ELSE
 INSERT INTO case_events(case_id,actor_id,kind,to_state,visibility) VALUES(gid,officer,'acknowledge','acknowledged','citizen'),(gid,officer,'inspect','under_investigation','citizen'),(gid,officer,'progress','in_progress','citizen');
 INSERT INTO case_events(case_id,actor_id,kind,to_state,note,visibility) VALUES(gid,officer,'resolve','resolution_submitted','Example repair completed. Illustrative pixel image.','citizen') RETURNING id INTO eid;
 INSERT INTO case_media(event_id,media_type,bytes) VALUES(eid,'image/png',decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF1kAAAAASUVORK5CYII=','base64'));
 INSERT INTO case_events(case_id,actor_id,kind,to_state,visibility) VALUES(gid,officer,'verification_requested','awaiting_verification','citizen');
 END IF;
 INSERT INTO publication_reviews(case_id,ward_id) VALUES(gid,ward);
 END LOOP;
END $$;
