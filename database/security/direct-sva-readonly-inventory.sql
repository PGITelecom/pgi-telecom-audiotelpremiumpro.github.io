-- READ ONLY. Documentary inventory, no grants, no alterations, no customer rows.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SELECT count(*) AS direct_sva_tables,
       count(*) FILTER (WHERE c.relrowsecurity) AS rls_enabled,
       count(*) FILTER (WHERE c.relforcerowsecurity) AS rls_forced
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relname LIKE 'direct_sva_%';
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced, count(p.policyname) AS policies
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
LEFT JOIN pg_policies p ON p.schemaname=n.nspname AND p.tablename=c.relname
WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relname LIKE 'direct_sva_%'
GROUP BY c.relname,c.relrowsecurity,c.relforcerowsecurity ORDER BY c.relname;
SELECT grantee,privilege_type,count(DISTINCT table_name) AS table_count
FROM information_schema.table_privileges
WHERE table_schema='public' AND table_name LIKE 'direct_sva_%'
GROUP BY grantee,privilege_type ORDER BY grantee,privilege_type;
-- This reflects grants visible to the reviewing SQL identity, not proof of
-- effective permissions for every role. Role inheritance and BYPASSRLS must
-- be evaluated separately, under controlled isolated acceptance.
ROLLBACK;
