-- Distribution SVA: acceptance against RESTORED CI fixture only. All changes roll back.
BEGIN;
DO $$
BEGIN
 IF current_database()<>'pgi_restore_test' OR session_user<>'pgi_test'
 OR current_setting('pgi.isolated_rls_test',true) IS DISTINCT FROM 'approved'
 THEN RAISE EXCEPTION 'Restored synthetic CI database required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM direct_sva_operator_controls WHERE id=1 AND operator_mode='preparation' AND NOT number_activation_enabled AND NOT payouts_enabled)
 THEN RAISE EXCEPTION 'Preparation locks missing'; END IF;
 IF EXISTS(SELECT 1 FROM direct_sva_customer_accounts)
 OR EXISTS(SELECT 1 FROM direct_sva_customer_cases)
 OR EXISTS(SELECT 1 FROM direct_sva_number_inventory)
 THEN RAISE EXCEPTION 'Unexpected Distribution data in synthetic restored database'; END IF;
END $$;
CREATE ROLE pgi_dsva_restore_ci_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO pgi_dsva_restore_ci_reader;
GRANT SELECT ON direct_sva_customer_accounts,direct_sva_customer_cases,direct_sva_number_inventory TO pgi_dsva_restore_ci_reader;
INSERT INTO tenants(slug,display_name,legal_name,tenant_type,status,country_code,billing_email)
VALUES ('dsva-restore-ci-a','Synthetic A','Synthetic A','customer','active','FR','a@example.test'),
       ('dsva-restore-ci-b','Synthetic B','Synthetic B','customer','active','FR','b@example.test');
INSERT INTO direct_sva_customer_accounts(tenant_id)
SELECT id FROM tenants WHERE slug IN ('dsva-restore-ci-a','dsva-restore-ci-b');
INSERT INTO direct_sva_customer_cases(tenant_id,public_reference,request_kind)
SELECT id,CASE slug WHEN 'dsva-restore-ci-a' THEN 'DSVA-RESTORE_A' ELSE 'DSVA-RESTORE_B' END,'new_number'
FROM tenants WHERE slug IN ('dsva-restore-ci-a','dsva-restore-ci-b');
INSERT INTO direct_sva_number_blocks(block_prefix) VALUES ('0890000000');
INSERT INTO direct_sva_number_inventory(block_id,e164,editor_tenant_id)
SELECT b.id,CASE t.slug WHEN 'dsva-restore-ci-a' THEN '+33890000000' ELSE '+33890000001' END,t.id
FROM tenants t CROSS JOIN direct_sva_number_blocks b
WHERE b.block_prefix='0890000000' AND t.slug IN ('dsva-restore-ci-a','dsva-restore-ci-b');
SELECT set_config('pgi.ci_fixture_a',(SELECT id::text FROM tenants WHERE slug='dsva-restore-ci-a'),true);
SELECT set_config('pgi.ci_fixture_b',(SELECT id::text FROM tenants WHERE slug='dsva-restore-ci-b'),true);
ALTER TABLE direct_sva_customer_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE direct_sva_customer_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY dsva_restore_ci_account ON direct_sva_customer_accounts FOR SELECT TO pgi_dsva_restore_ci_reader
 USING(tenant_id=nullif(current_setting('app.pgi_dsva_tenant_id',true),'')::bigint AND business_unit='direct_sva');
ALTER TABLE direct_sva_customer_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE direct_sva_customer_cases FORCE ROW LEVEL SECURITY;
CREATE POLICY dsva_restore_ci_case ON direct_sva_customer_cases FOR SELECT TO pgi_dsva_restore_ci_reader
 USING(tenant_id=nullif(current_setting('app.pgi_dsva_tenant_id',true),'')::bigint);
ALTER TABLE direct_sva_number_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE direct_sva_number_inventory FORCE ROW LEVEL SECURITY;
CREATE POLICY dsva_restore_ci_number ON direct_sva_number_inventory FOR SELECT TO pgi_dsva_restore_ci_reader
 USING(editor_tenant_id=nullif(current_setting('app.pgi_dsva_tenant_id',true),'')::bigint);
SET LOCAL ROLE pgi_dsva_restore_ci_reader;
DO $$
DECLARE
 a bigint:=current_setting('pgi.ci_fixture_a')::bigint;
 b bigint:=current_setting('pgi.ci_fixture_b')::bigint;
 expected bigint;
BEGIN
 IF current_user<>'pgi_dsva_restore_ci_reader' OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolsuper OR rolbypassrls))
 THEN RAISE EXCEPTION 'Role is privileged'; END IF;
 PERFORM set_config('app.pgi_dsva_tenant_id','',true);
 IF EXISTS(SELECT 1 FROM direct_sva_customer_accounts) OR EXISTS(SELECT 1 FROM direct_sva_customer_cases) OR EXISTS(SELECT 1 FROM direct_sva_number_inventory)
 THEN RAISE EXCEPTION 'Missing context leaks data'; END IF;
 FOREACH expected IN ARRAY ARRAY[a,b] LOOP
  PERFORM set_config('app.pgi_dsva_tenant_id',expected::text,true);
  IF (SELECT array_agg(tenant_id) FROM direct_sva_customer_accounts) IS DISTINCT FROM ARRAY[expected]
  OR (SELECT array_agg(tenant_id) FROM direct_sva_customer_cases) IS DISTINCT FROM ARRAY[expected]
  OR (SELECT array_agg(editor_tenant_id) FROM direct_sva_number_inventory) IS DISTINCT FROM ARRAY[expected]
  THEN RAISE EXCEPTION 'Cross-tenant disclosure or missing own record'; END IF;
 END LOOP;
 BEGIN
  UPDATE direct_sva_customer_cases SET status='closed' WHERE tenant_id=b;
  RAISE EXCEPTION 'Unexpected write access';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM count(*) FROM direct_sva_journal_entries;
  RAISE EXCEPTION 'Unexpected finance access';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('app.pgi_dsva_tenant_id','',true);
 IF EXISTS(SELECT 1 FROM direct_sva_customer_accounts) OR EXISTS(SELECT 1 FROM direct_sva_customer_cases) OR EXISTS(SELECT 1 FROM direct_sva_number_inventory)
 THEN RAISE EXCEPTION 'Context reset leaks data'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
\echo 'Distribution SVA restored synthetic database: tenant isolation, read-only grants and preparation locks passed'
