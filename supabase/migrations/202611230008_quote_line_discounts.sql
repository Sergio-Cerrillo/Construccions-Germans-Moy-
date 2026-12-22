begin;
alter table public.quote_lines add column if not exists discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100);
do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.save_quote(jsonb,boolean)'::regprocedure);
  if position('unit_cost, unit_price, discount_percent)' in definition) = 0 then
    if position('unit_cost, unit_price)' in definition) = 0 then raise exception 'Versión de save_quote no compatible'; end if;
    definition := replace(definition, 'unit_cost, unit_price)', 'unit_cost, unit_price, discount_percent)');
    definition := replace(definition, '(item->>''price'')::numeric);', '(item->>''price'')::numeric, coalesce((item->>''discount'')::numeric, 0));');
    definition := replace(definition, 'sum(quantity * unit_price)', 'sum(quantity * unit_price * (1 - discount_percent / 100))');
    execute definition;
  end if;
  definition := pg_get_functiondef('public.convert_quote_to_job(uuid)'::regprocedure);
  definition := replace(definition, 'sum(quantity * unit_price)', 'sum(quantity * unit_price * (1 - discount_percent / 100))');
  execute definition;
end;
$migration$;
commit;
