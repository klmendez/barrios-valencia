-- Supporting records are retained separately; operational cases remain in platform_state.
create table if not exists public.platform_case_material (
  source_section text not null,
  source_row integer not null,
  case_id text not null,
  relationship text not null check (relationship in ('principal', 'posible_relacion')),
  content jsonb not null,
  primary key (source_section, source_row)
);

create table if not exists public.platform_review_items (
  source_section text not null,
  source_row integer not null,
  content jsonb not null,
  primary key (source_section, source_row)
);

alter table public.platform_case_material enable row level security;
alter table public.platform_review_items enable row level security;
revoke all on public.platform_case_material, public.platform_review_items from anon, authenticated;
grant select on public.platform_case_material, public.platform_review_items to authenticated;

create policy "Members can read case material" on public.platform_case_material
  for select to authenticated using (exists (select 1 from public.platform_members where user_id = (select auth.uid())));
create policy "Members can read review items" on public.platform_review_items
  for select to authenticated using (exists (select 1 from public.platform_members where user_id = (select auth.uid())));
