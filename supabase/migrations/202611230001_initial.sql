-- Primera instalación: ejecutar una sola vez en un proyecto Supabase vacío.
-- Sin datos demo. Una empresa por proyecto. Operaciones compuestas pendientes de RPC.
begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete restrict,
 display_name text not null, role text not null check (role in ('director','admin','site_manager','worker')),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.company_settings (
 id boolean primary key default true check (id), name text not null,
 tax_id text, address text, invoice_series text not null default 'FAC', timezone text not null default 'Europe/Madrid', reminders boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.employees (
 id uuid primary key default gen_random_uuid(),
 profile_id uuid unique references public.profiles(id), name text not null, title text,
 hired_on date, left_on date, active boolean not null default true,
 check (left_on is null or hired_on is null or left_on >= hired_on),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.employee_rates (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid not null references public.employees(id), valid_from date not null,
 hourly_cost numeric(14,4) not null check (hourly_cost >= 0), overtime_multiplier numeric(6,3) not null default 1.5 check (overtime_multiplier >= 1), unique(employee_id, valid_from),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.employee_training (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid not null references public.employees(id), title text not null, expires_on date,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.contacts (
 id uuid primary key default gen_random_uuid(),
 kind text not null default 'customer' check (kind in ('customer','supplier','both')),
 name text not null, tax_id text, email text, phone text, address text, archived_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.leads (
 id uuid primary key default gen_random_uuid(),
 contact_id uuid references public.contacts(id), name text not null, email text, phone text,
 service text, message text, status text not null default 'new' check (status in ('new','contacted','visit','quoted','won','lost')),
 owner_id uuid references public.profiles(id), received_at timestamptz not null default now(), source text not null default 'manual' ,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.lead_notes (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references public.leads(id), body text not null, author_id uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.quotes (
 id uuid primary key default gen_random_uuid(),
 code text not null, version integer not null default 1 check (version > 0),
 previous_version_id uuid references public.quotes(id), lead_id uuid references public.leads(id), contact_id uuid references public.contacts(id),
 title text not null, status text not null default 'draft' check (status in ('draft','sent','accepted','rejected','expired')),
 discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
 tax_percent numeric(5,2) not null default 21 check (tax_percent between 0 and 100),
 valid_until date, accepted_at timestamptz, customer_snapshot jsonb not null default '{}', terms text, unique(code,version),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.quote_lines (
 id uuid primary key default gen_random_uuid(),
 quote_id uuid not null references public.quotes(id), position integer not null default 0,
 chapter text, title text not null, quantity numeric(14,4) not null check (quantity > 0), unit text not null default 'ud',
 unit_cost numeric(14,4) not null default 0 check (unit_cost >= 0), unit_price numeric(14,4) not null check (unit_price >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.jobs (
 id uuid primary key default gen_random_uuid(),
 code text not null unique, quote_id uuid unique references public.quotes(id), contact_id uuid references public.contacts(id),
 title text not null, address text, status text not null default 'planning' check (status in ('planning','active','paused','delivered','closed')),
 progress numeric(5,2) not null default 0 check (progress between 0 and 100), starts_on date, ends_on date,
 check (ends_on is null or starts_on is null or ends_on >= starts_on),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.job_financials (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null unique references public.jobs(id), budget numeric(14,2) not null default 0 check (budget >= 0), planned_cost numeric(14,2) not null default 0 check (planned_cost >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.job_members (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references public.jobs(id), employee_id uuid not null references public.employees(id), unique(job_id,employee_id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.job_entries (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references public.jobs(id), kind text not null, body text not null,
 occurred_on date not null default current_date, author_id uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.job_tasks (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references public.jobs(id), title text not null, done boolean not null default false,
 assigned_to uuid references public.employees(id), due_on date,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.equipment (
 id uuid primary key default gen_random_uuid(),
 name text not null, status text not null default 'available', maintenance_on date, archived_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.calendar_events (
 id uuid primary key default gen_random_uuid(),
 title text not null, job_id uuid references public.jobs(id), employee_id uuid references public.employees(id),
 equipment_id uuid references public.equipment(id), resource_label text, kind text not null,
 starts_at timestamptz not null, ends_at timestamptz not null, check (ends_at > starts_at),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.shifts (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid not null references public.employees(id), starts_at timestamptz not null default now(), ends_at timestamptz,
 source text not null default 'web', check (ends_at is null or ends_at > starts_at),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.shift_corrections (
 id uuid primary key default gen_random_uuid(),
 shift_id uuid not null references public.shifts(id), reason text not null,
 previous_start timestamptz not null, previous_end timestamptz, corrected_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.work_reports (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid not null references public.employees(id), job_id uuid not null references public.jobs(id), worked_on date not null,
 hours numeric(5,2) not null check (hours > 0 and hours <= 16), overtime numeric(5,2) not null default 0 check (overtime >= 0 and overtime <= hours),
 allowance numeric(14,2) not null default 0 check (allowance >= 0), body text not null, incident text,
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 approved_by uuid references public.profiles(id), approved_at timestamptz,
 check (status <> 'approved' or (approved_by is not null and approved_at is not null)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.absences (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid not null references public.employees(id), starts_on date not null, ends_on date not null,
 kind text not null check (kind in ('holiday','sick','personal','other')), reason text,
 status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
 reviewed_by uuid references public.profiles(id), reviewed_at timestamptz, check (ends_on >= starts_on),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.payrolls (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid not null references public.employees(id), period date not null check (extract(day from period) = 1),
 base numeric(14,2) not null default 0 check (base >= 0), extra numeric(14,2) not null default 0 check (extra >= 0),
 allowance numeric(14,2) not null default 0 check (allowance >= 0), deduction numeric(14,2) not null default 0 check (deduction >= 0),
 status text not null default 'draft' check (status in ('draft','reviewed','paid')), paid_at timestamptz, unique(employee_id,period),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.invoices (
 id uuid primary key default gen_random_uuid(),
 code text not null unique, job_id uuid references public.jobs(id), contact_id uuid not null references public.contacts(id),
 kind text not null check (kind in ('outgoing','incoming','credit')), original_invoice_id uuid references public.invoices(id),
 status text not null default 'draft' check (status in ('draft','issued','void')), issued_on date not null, due_on date,
 description text, customer_snapshot jsonb not null default '{}',
 check ((kind = 'credit') = (original_invoice_id is not null)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.invoice_lines (
 id uuid primary key default gen_random_uuid(),
 invoice_id uuid not null references public.invoices(id), position integer not null default 0, title text not null,
 quantity numeric(14,4) not null check (quantity > 0), unit_price numeric(14,4) not null check (unit_price >= 0),
 tax_percent numeric(5,2) not null default 21 check (tax_percent between 0 and 100),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.payments (
 id uuid primary key default gen_random_uuid(),
 invoice_id uuid not null references public.invoices(id), amount numeric(14,2) not null check (amount > 0),
 paid_on date not null, direction text not null check (direction in ('incoming','outgoing')), method text, reference text,
 idempotency_key uuid not null unique,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.materials (
 id uuid primary key default gen_random_uuid(),
 name text not null, unit text not null, minimum_stock numeric(14,4) not null default 0 check (minimum_stock >= 0),
 reference_cost numeric(14,4) not null default 0 check (reference_cost >= 0), archived_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.warehouses (
 id uuid primary key default gen_random_uuid(),
 name text not null unique,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.purchase_orders (
 id uuid primary key default gen_random_uuid(),
 code text not null unique, job_id uuid references public.jobs(id), supplier_id uuid not null references public.contacts(id),
 ordered_on date not null default current_date, status text not null default 'draft' check (status in ('draft','ordered','partial','received','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.purchase_lines (
 id uuid primary key default gen_random_uuid(),
 purchase_order_id uuid not null references public.purchase_orders(id), material_id uuid not null references public.materials(id),
 quantity numeric(14,4) not null check (quantity > 0), unit_cost numeric(14,4) not null check (unit_cost >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.stock_movements (
 id uuid primary key default gen_random_uuid(),
 material_id uuid not null references public.materials(id), warehouse_id uuid not null references public.warehouses(id),
 job_id uuid references public.jobs(id), purchase_line_id uuid references public.purchase_lines(id),
 quantity numeric(14,4) not null check (quantity <> 0), reason text not null, occurred_at timestamptz not null default now(),
 idempotency_key uuid not null unique,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.job_costs (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references public.jobs(id), amount numeric(14,2) not null check (amount >= 0), incurred_on date not null,
 kind text not null check (kind in ('labor','material','expense','opening')),
 work_report_id uuid unique references public.work_reports(id), stock_movement_id uuid unique references public.stock_movements(id),
 invoice_line_id uuid unique references public.invoice_lines(id), description text,
 check (num_nonnulls(work_report_id,stock_movement_id,invoice_line_id) <= 1),
 check ((kind = 'opening' and num_nonnulls(work_report_id,stock_movement_id,invoice_line_id) = 0)
 or (kind = 'labor' and work_report_id is not null)
 or (kind = 'material' and stock_movement_id is not null)
 or (kind = 'expense' and invoice_line_id is not null)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.documents (
 id uuid primary key default gen_random_uuid(),
 title text not null, job_id uuid references public.jobs(id), employee_id uuid references public.employees(id),
 category text not null, version integer not null default 1 check (version > 0),
 previous_version_id uuid references public.documents(id), bucket_id text not null default 'company-documents' check (bucket_id = 'company-documents'),
 object_path text not null unique, mime_type text not null, size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
 expires_on date, visibility text not null default 'admin' check (visibility in ('admin','job','employee')),
 check (visibility <> 'job' or job_id is not null), check (visibility <> 'employee' or employee_id is not null),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.audit_log (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid references public.profiles(id), table_name text not null, record_id uuid not null,
 action text not null check (action in ('INSERT','UPDATE','DELETE')), occurred_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create function private.current_role() returns text language sql stable security definer set search_path = '' as $$
 select role from public.profiles where id = (select auth.uid()) and active;
$$;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
 select coalesce(private.current_role() in ('director','admin'),false);
$$;
create function private.own_employee(target uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.employees where id = target and profile_id = (select auth.uid()) and active)
 and private.current_role() is not null;
$$;
create function private.can_access_job(target uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select private.is_admin() or exists (
 select 1 from public.job_members m join public.employees e on e.id = m.employee_id
 where m.job_id = target and e.profile_id = (select auth.uid()) and e.active and private.current_role() is not null);
$$;
create function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
 begin new.updated_at = now(); return new; end;
$$;
create function private.audit_change() returns trigger language plpgsql security definer set search_path = '' as $$
 begin
 insert into public.audit_log(actor_id,table_name,record_id,action)
 values (auth.uid(),tg_table_name,coalesce(new.id,old.id),tg_op);
 if tg_op = 'DELETE' then return old; end if;
 return new;
 end;
$$;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.current_role(), private.is_admin(), private.own_employee(uuid), private.can_access_job(uuid) to authenticated;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
create trigger touch_updated_at before update on public.profiles for each row execute function private.touch_updated_at();
create policy admin_read on public.profiles for select to authenticated using (private.is_admin());

alter table public.company_settings enable row level security;
revoke all on public.company_settings from anon, authenticated;
grant select on public.company_settings to authenticated;
create trigger touch_updated_at before update on public.company_settings for each row execute function private.touch_updated_at();
create policy admin_read on public.company_settings for select to authenticated using (private.is_admin());
grant insert, update on public.company_settings to authenticated;
create policy admin_insert on public.company_settings for insert to authenticated with check (private.is_admin());
create policy admin_update on public.company_settings for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.company_settings for each row execute function private.audit_change();

alter table public.employees enable row level security;
revoke all on public.employees from anon, authenticated;
grant select on public.employees to authenticated;
create trigger touch_updated_at before update on public.employees for each row execute function private.touch_updated_at();
create policy admin_read on public.employees for select to authenticated using (private.is_admin());
grant insert, update on public.employees to authenticated;
create policy admin_insert on public.employees for insert to authenticated with check (private.is_admin());
create policy admin_update on public.employees for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.employees for each row execute function private.audit_change();

alter table public.employee_rates enable row level security;
revoke all on public.employee_rates from anon, authenticated;
grant select on public.employee_rates to authenticated;
create trigger touch_updated_at before update on public.employee_rates for each row execute function private.touch_updated_at();
create policy admin_read on public.employee_rates for select to authenticated using (private.is_admin());
grant insert, update on public.employee_rates to authenticated;
create policy admin_insert on public.employee_rates for insert to authenticated with check (private.is_admin());
create policy admin_update on public.employee_rates for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.employee_rates for each row execute function private.audit_change();

alter table public.employee_training enable row level security;
revoke all on public.employee_training from anon, authenticated;
grant select on public.employee_training to authenticated;
create trigger touch_updated_at before update on public.employee_training for each row execute function private.touch_updated_at();
create policy admin_read on public.employee_training for select to authenticated using (private.is_admin());
grant insert, update on public.employee_training to authenticated;
create policy admin_insert on public.employee_training for insert to authenticated with check (private.is_admin());
create policy admin_update on public.employee_training for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.employee_training for each row execute function private.audit_change();

alter table public.contacts enable row level security;
revoke all on public.contacts from anon, authenticated;
grant select on public.contacts to authenticated;
create trigger touch_updated_at before update on public.contacts for each row execute function private.touch_updated_at();
create policy admin_read on public.contacts for select to authenticated using (private.is_admin());
grant insert, update on public.contacts to authenticated;
create policy admin_insert on public.contacts for insert to authenticated with check (private.is_admin());
create policy admin_update on public.contacts for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.contacts for each row execute function private.audit_change();

alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
grant select on public.leads to authenticated;
create trigger touch_updated_at before update on public.leads for each row execute function private.touch_updated_at();
create policy admin_read on public.leads for select to authenticated using (private.is_admin());
grant insert, update on public.leads to authenticated;
create policy admin_insert on public.leads for insert to authenticated with check (private.is_admin());
create policy admin_update on public.leads for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.leads for each row execute function private.audit_change();

alter table public.lead_notes enable row level security;
revoke all on public.lead_notes from anon, authenticated;
grant select on public.lead_notes to authenticated;
create trigger touch_updated_at before update on public.lead_notes for each row execute function private.touch_updated_at();
create policy admin_read on public.lead_notes for select to authenticated using (private.is_admin());
grant insert, update on public.lead_notes to authenticated;
create policy admin_insert on public.lead_notes for insert to authenticated with check (private.is_admin());
create policy admin_update on public.lead_notes for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.lead_notes for each row execute function private.audit_change();

alter table public.quotes enable row level security;
revoke all on public.quotes from anon, authenticated;
grant select on public.quotes to authenticated;
create trigger touch_updated_at before update on public.quotes for each row execute function private.touch_updated_at();
create policy admin_read on public.quotes for select to authenticated using (private.is_admin());
grant insert, update on public.quotes to authenticated;
create policy admin_insert on public.quotes for insert to authenticated with check (private.is_admin());
create policy admin_update on public.quotes for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.quotes for each row execute function private.audit_change();

alter table public.quote_lines enable row level security;
revoke all on public.quote_lines from anon, authenticated;
grant select on public.quote_lines to authenticated;
create trigger touch_updated_at before update on public.quote_lines for each row execute function private.touch_updated_at();
create policy admin_read on public.quote_lines for select to authenticated using (private.is_admin());
grant insert, update on public.quote_lines to authenticated;
create policy admin_insert on public.quote_lines for insert to authenticated with check (private.is_admin());
create policy admin_update on public.quote_lines for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.quote_lines for each row execute function private.audit_change();

alter table public.jobs enable row level security;
revoke all on public.jobs from anon, authenticated;
grant select on public.jobs to authenticated;
create trigger touch_updated_at before update on public.jobs for each row execute function private.touch_updated_at();
create policy admin_read on public.jobs for select to authenticated using (private.is_admin());
grant insert, update on public.jobs to authenticated;
create policy admin_insert on public.jobs for insert to authenticated with check (private.is_admin());
create policy admin_update on public.jobs for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.jobs for each row execute function private.audit_change();

alter table public.job_financials enable row level security;
revoke all on public.job_financials from anon, authenticated;
grant select on public.job_financials to authenticated;
create trigger touch_updated_at before update on public.job_financials for each row execute function private.touch_updated_at();
create policy admin_read on public.job_financials for select to authenticated using (private.is_admin());
grant insert, update on public.job_financials to authenticated;
create policy admin_insert on public.job_financials for insert to authenticated with check (private.is_admin());
create policy admin_update on public.job_financials for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.job_financials for each row execute function private.audit_change();

alter table public.job_members enable row level security;
revoke all on public.job_members from anon, authenticated;
grant select on public.job_members to authenticated;
create trigger touch_updated_at before update on public.job_members for each row execute function private.touch_updated_at();
create policy admin_read on public.job_members for select to authenticated using (private.is_admin());
grant insert, update on public.job_members to authenticated;
create policy admin_insert on public.job_members for insert to authenticated with check (private.is_admin());
create policy admin_update on public.job_members for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.job_members for each row execute function private.audit_change();

alter table public.job_entries enable row level security;
revoke all on public.job_entries from anon, authenticated;
grant select on public.job_entries to authenticated;
create trigger touch_updated_at before update on public.job_entries for each row execute function private.touch_updated_at();
create policy admin_read on public.job_entries for select to authenticated using (private.is_admin());
grant insert, update on public.job_entries to authenticated;
create policy admin_insert on public.job_entries for insert to authenticated with check (private.is_admin());
create policy admin_update on public.job_entries for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.job_entries for each row execute function private.audit_change();

alter table public.job_tasks enable row level security;
revoke all on public.job_tasks from anon, authenticated;
grant select on public.job_tasks to authenticated;
create trigger touch_updated_at before update on public.job_tasks for each row execute function private.touch_updated_at();
create policy admin_read on public.job_tasks for select to authenticated using (private.is_admin());
grant insert, update on public.job_tasks to authenticated;
create policy admin_insert on public.job_tasks for insert to authenticated with check (private.is_admin());
create policy admin_update on public.job_tasks for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.job_tasks for each row execute function private.audit_change();

alter table public.equipment enable row level security;
revoke all on public.equipment from anon, authenticated;
grant select on public.equipment to authenticated;
create trigger touch_updated_at before update on public.equipment for each row execute function private.touch_updated_at();
create policy admin_read on public.equipment for select to authenticated using (private.is_admin());
grant insert, update on public.equipment to authenticated;
create policy admin_insert on public.equipment for insert to authenticated with check (private.is_admin());
create policy admin_update on public.equipment for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.equipment for each row execute function private.audit_change();

alter table public.calendar_events enable row level security;
revoke all on public.calendar_events from anon, authenticated;
grant select on public.calendar_events to authenticated;
create trigger touch_updated_at before update on public.calendar_events for each row execute function private.touch_updated_at();
create policy admin_read on public.calendar_events for select to authenticated using (private.is_admin());
grant insert, update on public.calendar_events to authenticated;
create policy admin_insert on public.calendar_events for insert to authenticated with check (private.is_admin());
create policy admin_update on public.calendar_events for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.calendar_events for each row execute function private.audit_change();

alter table public.shifts enable row level security;
revoke all on public.shifts from anon, authenticated;
grant select on public.shifts to authenticated;
create trigger touch_updated_at before update on public.shifts for each row execute function private.touch_updated_at();
create policy admin_read on public.shifts for select to authenticated using (private.is_admin());
grant insert, update on public.shifts to authenticated;
create policy admin_insert on public.shifts for insert to authenticated with check (private.is_admin());
create policy admin_update on public.shifts for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.shifts for each row execute function private.audit_change();

alter table public.shift_corrections enable row level security;
revoke all on public.shift_corrections from anon, authenticated;
grant select on public.shift_corrections to authenticated;
create trigger touch_updated_at before update on public.shift_corrections for each row execute function private.touch_updated_at();
create policy admin_read on public.shift_corrections for select to authenticated using (private.is_admin());
grant insert, update on public.shift_corrections to authenticated;
create policy admin_insert on public.shift_corrections for insert to authenticated with check (private.is_admin());
create policy admin_update on public.shift_corrections for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.shift_corrections for each row execute function private.audit_change();

alter table public.work_reports enable row level security;
revoke all on public.work_reports from anon, authenticated;
grant select on public.work_reports to authenticated;
create trigger touch_updated_at before update on public.work_reports for each row execute function private.touch_updated_at();
create policy admin_read on public.work_reports for select to authenticated using (private.is_admin());
grant insert, update on public.work_reports to authenticated;
create policy admin_insert on public.work_reports for insert to authenticated with check (private.is_admin());
create policy admin_update on public.work_reports for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.work_reports for each row execute function private.audit_change();

alter table public.absences enable row level security;
revoke all on public.absences from anon, authenticated;
grant select on public.absences to authenticated;
create trigger touch_updated_at before update on public.absences for each row execute function private.touch_updated_at();
create policy admin_read on public.absences for select to authenticated using (private.is_admin());
grant insert, update on public.absences to authenticated;
create policy admin_insert on public.absences for insert to authenticated with check (private.is_admin());
create policy admin_update on public.absences for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.absences for each row execute function private.audit_change();

alter table public.payrolls enable row level security;
revoke all on public.payrolls from anon, authenticated;
grant select on public.payrolls to authenticated;
create trigger touch_updated_at before update on public.payrolls for each row execute function private.touch_updated_at();
create policy admin_read on public.payrolls for select to authenticated using (private.is_admin());
grant insert, update on public.payrolls to authenticated;
create policy admin_insert on public.payrolls for insert to authenticated with check (private.is_admin());
create policy admin_update on public.payrolls for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.payrolls for each row execute function private.audit_change();

alter table public.invoices enable row level security;
revoke all on public.invoices from anon, authenticated;
grant select on public.invoices to authenticated;
create trigger touch_updated_at before update on public.invoices for each row execute function private.touch_updated_at();
create policy admin_read on public.invoices for select to authenticated using (private.is_admin());
grant insert, update on public.invoices to authenticated;
create policy admin_insert on public.invoices for insert to authenticated with check (private.is_admin());
create policy admin_update on public.invoices for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.invoices for each row execute function private.audit_change();

alter table public.invoice_lines enable row level security;
revoke all on public.invoice_lines from anon, authenticated;
grant select on public.invoice_lines to authenticated;
create trigger touch_updated_at before update on public.invoice_lines for each row execute function private.touch_updated_at();
create policy admin_read on public.invoice_lines for select to authenticated using (private.is_admin());
grant insert, update on public.invoice_lines to authenticated;
create policy admin_insert on public.invoice_lines for insert to authenticated with check (private.is_admin());
create policy admin_update on public.invoice_lines for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.invoice_lines for each row execute function private.audit_change();

alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
create trigger touch_updated_at before update on public.payments for each row execute function private.touch_updated_at();
create policy admin_read on public.payments for select to authenticated using (private.is_admin());
grant insert, update on public.payments to authenticated;
create policy admin_insert on public.payments for insert to authenticated with check (private.is_admin());
create policy admin_update on public.payments for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.payments for each row execute function private.audit_change();

alter table public.materials enable row level security;
revoke all on public.materials from anon, authenticated;
grant select on public.materials to authenticated;
create trigger touch_updated_at before update on public.materials for each row execute function private.touch_updated_at();
create policy admin_read on public.materials for select to authenticated using (private.is_admin());
grant insert, update on public.materials to authenticated;
create policy admin_insert on public.materials for insert to authenticated with check (private.is_admin());
create policy admin_update on public.materials for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.materials for each row execute function private.audit_change();

alter table public.warehouses enable row level security;
revoke all on public.warehouses from anon, authenticated;
grant select on public.warehouses to authenticated;
create trigger touch_updated_at before update on public.warehouses for each row execute function private.touch_updated_at();
create policy admin_read on public.warehouses for select to authenticated using (private.is_admin());
grant insert, update on public.warehouses to authenticated;
create policy admin_insert on public.warehouses for insert to authenticated with check (private.is_admin());
create policy admin_update on public.warehouses for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.warehouses for each row execute function private.audit_change();

alter table public.purchase_orders enable row level security;
revoke all on public.purchase_orders from anon, authenticated;
grant select on public.purchase_orders to authenticated;
create trigger touch_updated_at before update on public.purchase_orders for each row execute function private.touch_updated_at();
create policy admin_read on public.purchase_orders for select to authenticated using (private.is_admin());
grant insert, update on public.purchase_orders to authenticated;
create policy admin_insert on public.purchase_orders for insert to authenticated with check (private.is_admin());
create policy admin_update on public.purchase_orders for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.purchase_orders for each row execute function private.audit_change();

alter table public.purchase_lines enable row level security;
revoke all on public.purchase_lines from anon, authenticated;
grant select on public.purchase_lines to authenticated;
create trigger touch_updated_at before update on public.purchase_lines for each row execute function private.touch_updated_at();
create policy admin_read on public.purchase_lines for select to authenticated using (private.is_admin());
grant insert, update on public.purchase_lines to authenticated;
create policy admin_insert on public.purchase_lines for insert to authenticated with check (private.is_admin());
create policy admin_update on public.purchase_lines for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.purchase_lines for each row execute function private.audit_change();

alter table public.stock_movements enable row level security;
revoke all on public.stock_movements from anon, authenticated;
grant select on public.stock_movements to authenticated;
create trigger touch_updated_at before update on public.stock_movements for each row execute function private.touch_updated_at();
create policy admin_read on public.stock_movements for select to authenticated using (private.is_admin());
grant insert, update on public.stock_movements to authenticated;
create policy admin_insert on public.stock_movements for insert to authenticated with check (private.is_admin());
create policy admin_update on public.stock_movements for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.stock_movements for each row execute function private.audit_change();

alter table public.job_costs enable row level security;
revoke all on public.job_costs from anon, authenticated;
grant select on public.job_costs to authenticated;
create trigger touch_updated_at before update on public.job_costs for each row execute function private.touch_updated_at();
create policy admin_read on public.job_costs for select to authenticated using (private.is_admin());
grant insert, update on public.job_costs to authenticated;
create policy admin_insert on public.job_costs for insert to authenticated with check (private.is_admin());
create policy admin_update on public.job_costs for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.job_costs for each row execute function private.audit_change();

alter table public.documents enable row level security;
revoke all on public.documents from anon, authenticated;
grant select on public.documents to authenticated;
create trigger touch_updated_at before update on public.documents for each row execute function private.touch_updated_at();
create policy admin_read on public.documents for select to authenticated using (private.is_admin());
grant insert, update on public.documents to authenticated;
create policy admin_insert on public.documents for insert to authenticated with check (private.is_admin());
create policy admin_update on public.documents for update to authenticated using (private.is_admin()) with check (private.is_admin());
create trigger audit_change after insert or update or delete on public.documents for each row execute function private.audit_change();

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
create trigger touch_updated_at before update on public.audit_log for each row execute function private.touch_updated_at();
create policy admin_read on public.audit_log for select to authenticated using (private.is_admin());

create policy assigned_read on public.documents for select to authenticated using ((visibility = 'job' and private.can_access_job(job_id)) or (visibility = 'employee' and private.own_employee(employee_id)));

create policy assigned_read on public.profiles for select to authenticated using (id = (select auth.uid()) and active);

create policy assigned_read on public.employees for select to authenticated using (private.own_employee(id));

create policy assigned_read on public.employee_training for select to authenticated using (private.own_employee(employee_id));

create policy assigned_read on public.jobs for select to authenticated using (private.can_access_job(id));

create policy assigned_read on public.job_members for select to authenticated using (private.can_access_job(job_id));

create policy assigned_read on public.job_entries for select to authenticated using (private.can_access_job(job_id));

create policy assigned_read on public.job_tasks for select to authenticated using (private.can_access_job(job_id));

create policy assigned_read on public.calendar_events for select to authenticated using (private.own_employee(employee_id) or private.can_access_job(job_id));

create policy assigned_read on public.shifts for select to authenticated using (private.own_employee(employee_id));

create policy assigned_read on public.shift_corrections for select to authenticated using (exists (select 1 from public.shifts s where s.id = shift_id and private.own_employee(s.employee_id)));

create policy assigned_read on public.work_reports for select to authenticated using (private.own_employee(employee_id));

create policy assigned_read on public.absences for select to authenticated using (private.own_employee(employee_id));

create policy assigned_read on public.payrolls for select to authenticated using (private.own_employee(employee_id) and status in ('reviewed','paid'));
create index employees_profile_id_idx on public.employees(profile_id);
create index employee_rates_employee_id_idx on public.employee_rates(employee_id);
create index employee_training_employee_id_idx on public.employee_training(employee_id);
create index leads_contact_id_idx on public.leads(contact_id);
create index leads_owner_id_idx on public.leads(owner_id);
create index lead_notes_lead_id_idx on public.lead_notes(lead_id);
create index lead_notes_author_id_idx on public.lead_notes(author_id);
create index quotes_previous_version_id_idx on public.quotes(previous_version_id);
create index quotes_lead_id_idx on public.quotes(lead_id);
create index quotes_contact_id_idx on public.quotes(contact_id);
create index quote_lines_quote_id_idx on public.quote_lines(quote_id);
create index jobs_quote_id_idx on public.jobs(quote_id);
create index jobs_contact_id_idx on public.jobs(contact_id);
create index job_financials_job_id_idx on public.job_financials(job_id);
create index job_members_job_id_idx on public.job_members(job_id);
create index job_members_employee_id_idx on public.job_members(employee_id);
create index job_entries_job_id_idx on public.job_entries(job_id);
create index job_entries_author_id_idx on public.job_entries(author_id);
create index job_tasks_job_id_idx on public.job_tasks(job_id);
create index job_tasks_assigned_to_idx on public.job_tasks(assigned_to);
create index calendar_events_job_id_idx on public.calendar_events(job_id);
create index calendar_events_employee_id_idx on public.calendar_events(employee_id);
create index calendar_events_equipment_id_idx on public.calendar_events(equipment_id);
create index shifts_employee_id_idx on public.shifts(employee_id);
create index shift_corrections_shift_id_idx on public.shift_corrections(shift_id);
create index shift_corrections_corrected_by_idx on public.shift_corrections(corrected_by);
create index work_reports_employee_id_idx on public.work_reports(employee_id);
create index work_reports_job_id_idx on public.work_reports(job_id);
create index work_reports_approved_by_idx on public.work_reports(approved_by);
create index absences_employee_id_idx on public.absences(employee_id);
create index absences_reviewed_by_idx on public.absences(reviewed_by);
create index payrolls_employee_id_idx on public.payrolls(employee_id);
create index invoices_job_id_idx on public.invoices(job_id);
create index invoices_contact_id_idx on public.invoices(contact_id);
create index invoices_original_invoice_id_idx on public.invoices(original_invoice_id);
create index invoice_lines_invoice_id_idx on public.invoice_lines(invoice_id);
create index payments_invoice_id_idx on public.payments(invoice_id);
create index purchase_orders_job_id_idx on public.purchase_orders(job_id);
create index purchase_orders_supplier_id_idx on public.purchase_orders(supplier_id);
create index purchase_lines_purchase_order_id_idx on public.purchase_lines(purchase_order_id);
create index purchase_lines_material_id_idx on public.purchase_lines(material_id);
create index stock_movements_material_id_idx on public.stock_movements(material_id);
create index stock_movements_warehouse_id_idx on public.stock_movements(warehouse_id);
create index stock_movements_job_id_idx on public.stock_movements(job_id);
create index stock_movements_purchase_line_id_idx on public.stock_movements(purchase_line_id);
create index job_costs_job_id_idx on public.job_costs(job_id);
create index job_costs_work_report_id_idx on public.job_costs(work_report_id);
create index job_costs_stock_movement_id_idx on public.job_costs(stock_movement_id);
create index job_costs_invoice_line_id_idx on public.job_costs(invoice_line_id);
create index documents_job_id_idx on public.documents(job_id);
create index documents_employee_id_idx on public.documents(employee_id);
create index documents_previous_version_id_idx on public.documents(previous_version_id);
create index audit_log_actor_id_idx on public.audit_log(actor_id);

create unique index one_open_shift_per_employee on public.shifts(employee_id) where ends_at is null;
create index shifts_employee_start_idx on public.shifts(employee_id,starts_at);
create index events_interval_idx on public.calendar_events(starts_at,ends_at);
create index reports_status_date_idx on public.work_reports(status,worked_on);
create index leads_status_idx on public.leads(status,received_at);
create index documents_expiry_idx on public.documents(expires_on) where expires_on is not null;

-- Los archivos no se guardan en Postgres/base64. Bucket privado, máximo 20 MiB.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('company-documents','company-documents',false,20971520,
 array['application/pdf','image/jpeg','image/png','image/webp']);
create policy moya_documents_read on storage.objects for select to authenticated using (
 bucket_id = 'company-documents' and exists (
 select 1 from public.documents d where d.object_path = name and d.bucket_id = bucket_id
 ));
create policy moya_documents_upload on storage.objects for insert to authenticated
with check (bucket_id = 'company-documents' and private.is_admin() and exists (
 select 1 from public.documents d where d.object_path = name and d.bucket_id = bucket_id));
-- Sin UPDATE/DELETE: cada versión se sube con ruta UUID nueva.
commit;
