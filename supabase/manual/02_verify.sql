-- Comprobación de estructura tras la instalación (SQL Editor).
select tablename, rowsecurity from pg_tables
where schemaname = 'public' order by tablename;
select tablename, policyname, cmd from pg_policies
where schemaname in ('public','storage') order by tablename, policyname;
select id, public, file_size_limit from storage.buckets where id = 'company-documents';
-- Deben ser 0: tablas propias sin RLS y permisos anónimos sobre tablas propias.
select count(*) as tables_without_rls from pg_tables
where schemaname = 'public' and not rowsecurity;
select table_name, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'anon';
