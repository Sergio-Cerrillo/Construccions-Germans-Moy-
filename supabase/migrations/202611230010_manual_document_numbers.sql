begin;
create unique index if not exists quotes_manual_code_version_unique on public.quotes(lower(btrim(code)), version);
create unique index if not exists invoices_manual_code_unique on public.invoices(lower(btrim(code)));
do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.save_quote(jsonb,boolean)'::regprocedure);
  if position('code = btrim(p_quote' in definition) = 0 then
    if position('update public.quotes set title = ' in definition) = 0 then raise exception 'Versión de save_quote no compatible'; end if;
    definition := replace(definition, 'select * into target', 'if nullif(btrim(p_quote->>''code''), '''') is null or length(btrim(p_quote->>''code'')) > 50 then raise exception ''Introduce el número de presupuesto (máximo 50 caracteres).''; end if; select * into target');
    definition := replace(definition, 'update public.quotes set title = ', 'update public.quotes set code = btrim(p_quote->>''code''), title = ');
    execute definition;
  end if;
  definition := pg_get_functiondef('public.save_invoice_draft(jsonb)'::regprocedure);
  if position('''BOR-'' || result::text' in definition) > 0 then
    definition := replace(definition, 'select * into j', 'if nullif(btrim(p_draft->>''code''), '''') is null or length(btrim(p_draft->>''code'')) > 50 then raise exception ''Introduce el número de factura (máximo 50 caracteres).''; end if; select * into j');
    definition := replace(definition, '''BOR-'' || result::text', 'btrim(p_draft->>''code'')');
    definition := replace(definition, 'do update set issued_on = ', 'do update set code = excluded.code, issued_on = ');
    execute definition;
  end if;
end;
$migration$;
commit;
