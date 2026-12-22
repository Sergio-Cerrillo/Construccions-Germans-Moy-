begin;

-- Keep file cleanup durable: Storage is a separate service, outside this transaction.
create table public.job_deletion_files (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null,
 bucket_id text not null,
 object_path text not null,
 created_at timestamptz not null default now()
);
alter table public.job_deletion_files enable row level security;
revoke all on public.job_deletion_files from public, anon, authenticated;
grant select, delete on public.job_deletion_files to service_role;

-- A distinct RPC prevents older installations from silently using the guarded deletion.
create function public.delete_job_cascade(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare j public.jobs%rowtype; invoice_ids uuid[]; purchase_ids uuid[]; movement_ids uuid[];
begin
 if private.is_admin() is distinct from true then raise exception 'No tienes permiso para eliminar obras.'; end if;
 select * into j from public.jobs where id = p_id for update;
 if not found then raise exception 'La obra ya no existe. Recarga la página.'; end if;

 -- Lock children before collecting their dependencies. Restrictive foreign keys
 -- roll back the entire deletion if an unexpected external reference appears.
 perform 1 from public.invoices where job_id = j.id for update;
 with recursive linked as (
  select id from public.invoices where job_id = j.id
  union
  select i.id from public.invoices i join linked l on i.original_invoice_id = l.id
  where i.job_id is null or i.job_id = j.id
 ) select coalesce(array_agg(id), '{}'::uuid[]) into invoice_ids from linked;
 perform 1 from public.invoices where id = any(invoice_ids) for update;
 perform 1 from public.purchase_orders where job_id = j.id for update;
 select coalesce(array_agg(id), '{}'::uuid[]) into purchase_ids from public.purchase_orders where job_id = j.id;
 perform 1 from public.stock_movements where job_id = j.id for update;
 select coalesce(array_agg(id), '{}'::uuid[]) into movement_ids from public.stock_movements where job_id = j.id;

 -- Remove only this work's costs. Other works' references are never cascaded.
 delete from public.job_costs where job_id = j.id;
 delete from public.payments where invoice_id = any(invoice_ids);
 delete from public.invoice_lines where invoice_id = any(invoice_ids);
 delete from public.invoices where id = any(invoice_ids);
 delete from public.work_reports where job_id = j.id;
 delete from public.stock_movements where id = any(movement_ids);
 -- Retain movements used by other works, preserving their quantities/history.
 update public.stock_movements set purchase_line_id = null
 where purchase_line_id in (select id from public.purchase_lines where purchase_order_id = any(purchase_ids));
 delete from public.purchase_lines where purchase_order_id = any(purchase_ids);
 delete from public.purchase_orders where id = any(purchase_ids);

 perform 1 from public.documents where job_id = j.id for update;
 insert into public.job_deletion_files(job_id,bucket_id,object_path)
 select j.id,bucket_id,object_path from public.documents where job_id = j.id;
 -- Preserve any later version attached outside this work.
 update public.documents set previous_version_id = null
 where job_id is distinct from j.id and previous_version_id in (select id from public.documents where job_id = j.id);
 delete from public.documents where job_id = j.id;
 delete from public.calendar_events where job_id = j.id;
 delete from public.job_tasks where job_id = j.id;
 delete from public.job_entries where job_id = j.id;
 delete from public.job_members where job_id = j.id;
 delete from public.job_financials where job_id = j.id;
 delete from public.jobs where id = j.id;
end; $$;
revoke all on function public.delete_job_cascade(uuid) from public, anon;
grant execute on function public.delete_job_cascade(uuid) to authenticated;

-- The previous entry point must follow the same behavior after this update.
create or replace function public.delete_job(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
 perform public.delete_job_cascade(p_id);
end; $$;
commit;
