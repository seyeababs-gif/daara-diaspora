-- Journal technique des appels en direct (diagnostic des coupures sur un vrai téléphone).
-- Chaque participant connecté peut déposer le journal de SON appareil ; seuls les administrateurs le lisent.
create table if not exists public.call_logs (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  room text not null check (length(room) <= 80),
  reason text check (length(reason) <= 40),
  ua text check (length(ua) <= 300),
  lines jsonb not null default '[]'::jsonb check (pg_column_size(lines) <= 20000),
  created_at timestamptz not null default now()
);
alter table public.call_logs enable row level security;
create policy "own call log insert" on public.call_logs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "admin reads call logs" on public.call_logs for select to authenticated using ((select is_admin()));
create index if not exists call_logs_created on public.call_logs (created_at desc);
revoke all on public.call_logs from anon;
revoke all on public.call_logs from authenticated;
grant insert (room, reason, ua, lines) on public.call_logs to authenticated;
grant select on public.call_logs to authenticated;
grant usage on sequence public.call_logs_id_seq to authenticated;
