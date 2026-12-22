-- Programme de mémorisation en autonomie : un plan par apprenant (adulte ou enfant), modifiable par son compte.
create table if not exists public.hifz_plans (
  child_id uuid primary key references public.children(id) on delete cascade,
  plan jsonb not null check (pg_column_size(plan) <= 400000),
  updated_at timestamptz not null default now()
);
alter table public.hifz_plans enable row level security;
create policy "hifz own" on public.hifz_plans for all to authenticated
  using (exists (select 1 from public.children c where c.id = child_id and c.parent_id = (select auth.uid())))
  with check (exists (select 1 from public.children c where c.id = child_id and c.parent_id = (select auth.uid())));
create policy "hifz admin read" on public.hifz_plans for select to authenticated using ((select is_admin()));
revoke all on public.hifz_plans from anon;
grant select, insert, update, delete on public.hifz_plans to authenticated;
