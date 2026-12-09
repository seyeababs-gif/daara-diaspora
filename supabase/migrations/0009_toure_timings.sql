-- Minutage des versets de Cheikh Mohamed El Hadi Touré dans ses enregistrements complets.
-- Rempli automatiquement (auto = true, checked = false : « à vérifier »), puis corrigé à l'oreille
-- depuis l'écoute animée (mode « Corriger »), avec un code de correction.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.toure_timings (
  surah smallint not null check (surah between 1 and 114),
  verse smallint not null check (verse between 1 and 286),
  t_from real not null check (t_from >= 0),
  t_to real not null,
  checked boolean not null default false,
  auto boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (surah, verse),
  check (t_to > t_from)
);
alter table public.toure_timings enable row level security;
create policy "lecture publique du minutage" on public.toure_timings for select to anon, authenticated using (true);

-- Code de correction (haché). Le code réel n'est pas dans ce fichier : il a été défini directement en base.
-- Pour le changer : update public.toure_settings set pin_hash = extensions.crypt('NOUVEAU_CODE', extensions.gen_salt('bf'));
create table if not exists public.toure_settings (id boolean primary key default true check (id), pin_hash text not null);
alter table public.toure_settings enable row level security;

create or replace function public.save_toure_timing(p_surah int, p_verse int, p_from real, p_to real, p_checked boolean, p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from toure_settings where pin_hash = extensions.crypt(p_pin, pin_hash)) then
    raise exception 'Code de correction incorrect';
  end if;
  if p_to <= p_from or p_from < 0 then raise exception 'Minutage invalide'; end if;
  insert into toure_timings (surah, verse, t_from, t_to, checked, auto, updated_at)
  values (p_surah, p_verse, p_from, p_to, coalesce(p_checked, true), false, now())
  on conflict (surah, verse) do update set t_from = excluded.t_from, t_to = excluded.t_to,
    checked = excluded.checked, auto = false, updated_at = now();
end $$;
revoke all on function public.save_toure_timing(int, int, real, real, boolean, text) from public;
grant execute on function public.save_toure_timing(int, int, real, real, boolean, text) to anon, authenticated;

create or replace function public.check_toure_pin(p_pin text) returns boolean
language sql security definer set search_path = public, extensions as $$
  select exists (select 1 from toure_settings where pin_hash = extensions.crypt(p_pin, pin_hash));
$$;
revoke all on function public.check_toure_pin(text) from public;
grant execute on function public.check_toure_pin(text) to anon, authenticated;
