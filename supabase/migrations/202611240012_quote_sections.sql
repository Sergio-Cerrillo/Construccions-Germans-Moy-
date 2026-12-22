begin;
alter table public.quotes add column sections jsonb not null default '[]' check(jsonb_typeof(sections)='array');
do $migration$
declare definition text;
begin
 definition:=pg_get_functiondef('public.save_quote(jsonb,boolean)'::regprocedure);
 definition:=replace(definition,'update public.quotes set code = ','update public.quotes set sections = coalesce(p_quote->''sections'',''[]''::jsonb), code = ');
 execute definition;
end;
$migration$;
commit;
