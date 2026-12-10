create table if not exists public.platform_history_labor_passwords (
  case_id text primary key check (case_id ~ '^BV-[A-Za-z0-9-]+$'),
  ciphertext text not null,
  updated_at timestamptz not null default now()
);

alter table public.platform_history_labor_passwords enable row level security;
revoke all on public.platform_history_labor_passwords from public, anon, authenticated;
grant select, insert, update on public.platform_history_labor_passwords to authenticated;

drop policy if exists "Platform members can manage protected history passwords" on public.platform_history_labor_passwords;
create policy "Platform members can manage protected history passwords"
on public.platform_history_labor_passwords for all to authenticated
using (exists (select 1 from public.platform_members where user_id = (select auth.uid())))
with check (exists (
  select 1 from public.platform_members where user_id = (select auth.uid())
) and exists (
  select 1 from public.platform_state s, jsonb_array_elements(s.data->'cases') c
  where s.id = 1 and c->>'id' = case_id
));
