-- Fictional training geography near 0° longitude, unrelated to Vijayawada.
INSERT INTO geo_releases(id,version,source,source_kind,format,checksum,effective_from,status,activated_at)
VALUES('80000000-0000-4000-8000-000000000001','synthetic-2026-a','generated training geometry','synthetic','geojson',repeat('0',64),'2025-01-01','active',now()) ON CONFLICT DO NOTHING;
INSERT INTO geo_features(id,release_id,kind,external_id,label,geometry,ward_id,department_id,category_id,effective_from) VALUES
('81000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','municipality','training-city','Training municipality',ST_Multi(ST_GeomFromText('POLYGON((0 0,0 2,3 2,3 0,0 0))',4326)),NULL,NULL,NULL,'2025-01-01'),
('81000000-0000-4000-8000-000000000002','80000000-0000-4000-8000-000000000001','zone','training-zone','Training zone',ST_Multi(ST_GeomFromText('POLYGON((0 0,0 2,3 2,3 0,0 0))',4326)),NULL,NULL,NULL,'2025-01-01'),
('81000000-0000-4000-8000-000000000003','80000000-0000-4000-8000-000000000001','ward','ward-a','Example Ward A',ST_Multi(ST_GeomFromText('POLYGON((0 0,0 1,1 1,1 0,0 0))',4326)),'10000000-0000-4000-8000-000000000001',NULL,NULL,'2025-01-01'),
('81000000-0000-4000-8000-000000000004','80000000-0000-4000-8000-000000000001','ward','ward-b','Example Ward B',ST_Multi(ST_GeomFromText('POLYGON((1 0,1 1,2 1,2 0,1 0))',4326)),'10000000-0000-4000-8000-000000000002',NULL,NULL,'2025-01-01'),
('81000000-0000-4000-8000-000000000005','80000000-0000-4000-8000-000000000001','service_area','drainage-a','Training drainage service',ST_Multi(ST_GeomFromText('POLYGON((0 0,0 1,2 1,2 0,0 0))',4326)),NULL,'20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000003','2025-01-01'),
('81000000-0000-4000-8000-000000000006','80000000-0000-4000-8000-000000000001','service_area','sanitation-a','Training sanitation service',ST_Multi(ST_GeomFromText('POLYGON((0.5 0,0.5 1.5,2.5 1.5,2.5 0,0.5 0))',4326)),NULL,'20000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','2025-01-01')
ON CONFLICT DO NOTHING;
INSERT INTO wards(id,name,source,version,synthetic,boundary)
VALUES('10000000-0000-4000-8000-000000000003','Example Ward C','synthetic fixture','demo-1',true,ST_Multi(ST_GeomFromText('MULTIPOLYGON(((2 0,2 1,2.4 1,2.4 0,2 0)),((2.6 0,2.6 1,3 1,3 0,2.6 0)))',4326))) ON CONFLICT DO NOTHING;
INSERT INTO geo_features(id,release_id,kind,external_id,label,geometry,ward_id,effective_from)
VALUES('81000000-0000-4000-8000-000000000007','80000000-0000-4000-8000-000000000001','ward','ward-c','Example Ward C',ST_Multi(ST_GeomFromText('MULTIPOLYGON(((2 0,2 1,2.4 1,2.4 0,2 0)),((2.6 0,2.6 1,3 1,3 0,2.6 0)))',4326)),'10000000-0000-4000-8000-000000000003','2025-01-01') ON CONFLICT DO NOTHING;
UPDATE officer_profiles SET substitute_id='30000000-0000-4000-8000-000000000006' WHERE user_id='30000000-0000-4000-8000-000000000003' AND substitute_id IS NULL;
UPDATE grievance_locations SET point=ST_SetSRID(ST_MakePoint(0.45,0.45),4326),source='pin',release_id='80000000-0000-4000-8000-000000000001'
WHERE case_id='70000000-0000-4000-8000-000000000001' AND point IS NULL;
UPDATE grievance_locations SET point=ST_SetSRID(ST_MakePoint(0.48,0.47),4326),source='pin',release_id='80000000-0000-4000-8000-000000000001'
WHERE case_id='70000000-0000-4000-8000-000000000002' AND point IS NULL;

