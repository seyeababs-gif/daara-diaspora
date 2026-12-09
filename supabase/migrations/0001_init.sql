-- Daara Diaspora : schéma initial
-- Rôles : parent (famille de la diaspora), teacher (enseignant au Sénégal), admin (équipe).
-- Principe de protection de l'enfant : un enseignant ne voit que les enfants qu'il a en cours,
-- il n'existe aucune messagerie privée enseignant–enfant, tout passe par le compte parent.

create extension if not exists pgcrypto;

-- ---------- Profils ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'parent' check (role in ('parent','teacher','admin')),
  full_name text not null default '',
  phone text,
  country text,
  timezone text not null default 'Europe/Paris',
  created_at timestamptz not null default now()
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 40),
  birth_year int check (birth_year between 2000 and 2030),
  avatar_color text default '#e0a526',
  level text not null default 'debutant' check (level in ('debutant','lecture','hifz')),
  created_at timestamptz not null default now()
);
create index on public.children(parent_id);

create table public.teachers (
  id uuid primary key references public.profiles on delete cascade,
  city text,
  bio text,
  specialties text[] not null default '{}',
  languages text[] not null default '{}',
  years_experience int default 0,
  gender text check (gender in ('f','m')),
  ijaza boolean not null default false,
  verified boolean not null default false,
  verified_at timestamptz,
  id_document_path text,           -- pièce d'identité (bucket privé "teacher-docs")
  payout_method text default 'wave' check (payout_method in ('wave','orange_money','free_money','bank')),
  payout_account text,
  color text default '#0e4d3c'
);

-- Disponibilités hebdomadaires en minutes UTC (Dakar est à UTC+0 toute l'année).
create table public.availability (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_minute_utc int not null check (start_minute_utc between 0 and 1439),
  unique (teacher_id, weekday, start_minute_utc)
);

-- ---------- Cours ----------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers,
  child_id uuid not null references public.children on delete cascade,
  parent_id uuid not null references public.profiles,
  starts_at timestamptz not null,
  duration_min int not null default 45,
  status text not null default 'booked' check (status in ('booked','done','cancelled','no_show')),
  room text not null default encode(extensions.gen_random_bytes(9), 'hex'),
  focus_surah int check (focus_surah between 1 and 114),
  recording_url text,
  created_at timestamptz not null default now()
);
create unique index bookings_no_double on public.bookings(teacher_id, starts_at) where status <> 'cancelled';
create index on public.bookings(child_id, starts_at);
create index on public.bookings(teacher_id, starts_at);

create table public.ayah_evaluations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings on delete set null,
  child_id uuid not null references public.children on delete cascade,
  teacher_id uuid not null references public.teachers,
  surah int not null check (surah between 1 and 114),
  ayah int not null check (ayah >= 1),
  grade text not null check (grade in ('ok','review','tajwid')),
  note text,
  created_at timestamptz not null default now()
);
create index on public.ayah_evaluations(child_id, surah);

create table public.memorization (
  child_id uuid not null references public.children on delete cascade,
  surah int not null check (surah between 1 and 114),
  state text not null default 'learning' check (state in ('learning','memorized')),
  ease real not null default 2.5,
  interval_days int not null default 0,
  reps int not null default 0,
  last_reviewed_at timestamptz,
  due_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (child_id, surah)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings on delete set null,
  child_id uuid not null references public.children on delete cascade,
  teacher_id uuid not null references public.teachers,
  body text not null check (char_length(body) between 1 and 4000),
  homework text,
  mood smallint check (mood between 1 and 3),
  created_at timestamptz not null default now()
);
create index on public.reports(child_id, created_at desc);

create table public.recitations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children on delete cascade,
  surah int check (surah between 1 and 114),
  storage_path text not null,       -- bucket privé "recitations", chemin {child_id}/{fichier}
  status text not null default 'pending' check (status in ('pending','reviewed')),
  teacher_id uuid references public.teachers,
  feedback text,
  created_at timestamptz not null default now()
);

create table public.rewards (
  child_id uuid primary key references public.children on delete cascade,
  stars int not null default 0,
  streak int not null default 0,
  last_active date,
  games_won int not null default 0,
  reviews int not null default 0,
  listened int not null default 0
);

create table public.subscriptions (
  parent_id uuid primary key references public.profiles on delete cascade,
  plan text not null default 'regulier' check (plan in ('decouverte','regulier','hifz')),
  status text not null default 'trialing' check (status in ('trialing','active','past_due','canceled')),
  stripe_customer_id text,
  current_period_end timestamptz
);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers,
  amount_fcfa int not null check (amount_fcfa > 0),
  sessions int not null default 0,
  method text not null,
  status text not null default 'requested' check (status in ('requested','paid','rejected')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- Journal des signalements (sécurité). Un parent peut signaler un problème sur une séance.
create table public.safety_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles,
  booking_id uuid references public.bookings,
  body text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Fonctions d'aide pour la sécurité ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_parent_of(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from children where id = c and parent_id = auth.uid());
$$;

-- Un enseignant n'a accès qu'aux enfants avec qui il a au moins un cours.
create or replace function public.teaches(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bookings where child_id = c and teacher_id = auth.uid() and status <> 'cancelled');
$$;

-- Création automatique du profil à l'inscription (jamais admin par cette voie).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := coalesce(new.raw_user_meta_data->>'role', 'parent');
begin
  if r not in ('parent','teacher') then r := 'parent'; end if;
  insert into profiles (id, role, full_name, timezone)
  values (new.id, r, coalesce(new.raw_user_meta_data->>'full_name', ''), coalesce(new.raw_user_meta_data->>'timezone', 'Europe/Paris'));
  if r = 'teacher' then insert into teachers (id) values (new.id); end if;
  if r = 'parent' then insert into subscriptions (parent_id) values (new.id); end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.new_child_rewards() returns trigger
language plpgsql security definer set search_path = public as $$
begin insert into rewards (child_id) values (new.id) on conflict do nothing; return new; end $$;
create trigger on_child_created after insert on public.children for each row execute function public.new_child_rewards();

-- Un profil ne peut pas changer son propre rôle ; un enseignant ne peut pas se vérifier lui-même.
create or replace function public.guard_privileges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then return new; end if;
  if tg_table_name = 'profiles' and new.role <> old.role then raise exception 'role change not allowed'; end if;
  if tg_table_name = 'teachers' and (new.verified <> old.verified or new.verified_at is distinct from old.verified_at) then
    raise exception 'verification is admin-only'; end if;
  return new;
end $$;
create trigger guard_profiles before update on public.profiles for each row execute function public.guard_privileges();
create trigger guard_teachers before update on public.teachers for each row execute function public.guard_privileges();

-- Réservation : seulement dans le futur, avec un enseignant vérifié, pour son propre enfant.
create or replace function public.check_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.starts_at < now() + interval '1 hour' then raise exception 'slot too soon'; end if;
    if not exists (select 1 from teachers where id = new.teacher_id and verified) then raise exception 'teacher not verified'; end if;
    if not exists (select 1 from children where id = new.child_id and parent_id = new.parent_id) then raise exception 'not your child'; end if;
  end if;
  return new;
end $$;
create trigger check_booking before insert on public.bookings for each row execute function public.check_booking();

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.children enable row level security;
alter table public.teachers enable row level security;
alter table public.availability enable row level security;
alter table public.bookings enable row level security;
alter table public.ayah_evaluations enable row level security;
alter table public.memorization enable row level security;
alter table public.reports enable row level security;
alter table public.recitations enable row level security;
alter table public.rewards enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payouts enable row level security;
alter table public.safety_reports enable row level security;

-- profils : chacun voit le sien ; les noms des enseignants vérifiés sont publics ; un enseignant voit le nom des parents de ses élèves.
create policy "own profile" on profiles for select using (id = auth.uid() or is_admin());
create policy "verified teachers public" on profiles for select using (exists (select 1 from teachers t where t.id = profiles.id and t.verified));
create policy "teacher sees parents of students" on profiles for select using (exists (select 1 from bookings b where b.parent_id = profiles.id and b.teacher_id = auth.uid()));
create policy "update own profile" on profiles for update using (id = auth.uid() or is_admin());

create policy "parent children" on children for all using (parent_id = auth.uid() or is_admin()) with check (parent_id = auth.uid() or is_admin());
create policy "teacher sees students" on children for select using (teaches(id));

create policy "teachers readable" on teachers for select using (verified or id = auth.uid() or is_admin());
create policy "teacher edits self" on teachers for update using (id = auth.uid() or is_admin());

create policy "availability readable" on availability for select using (true);
create policy "teacher manages availability" on availability for all using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());

create policy "booking visible to parties" on bookings for select using (parent_id = auth.uid() or teacher_id = auth.uid() or is_admin());
create policy "parent books" on bookings for insert with check (parent_id = auth.uid());
create policy "parties update booking" on bookings for update using (parent_id = auth.uid() or teacher_id = auth.uid() or is_admin());

create policy "eval read" on ayah_evaluations for select using (is_parent_of(child_id) or teacher_id = auth.uid() or is_admin());
create policy "eval write" on ayah_evaluations for insert with check (teacher_id = auth.uid() and teaches(child_id));
create policy "eval delete" on ayah_evaluations for delete using (teacher_id = auth.uid());

create policy "memo read" on memorization for select using (is_parent_of(child_id) or teaches(child_id) or is_admin());
create policy "memo write" on memorization for all using (is_parent_of(child_id) or teaches(child_id)) with check (is_parent_of(child_id) or teaches(child_id));

create policy "reports read" on reports for select using (is_parent_of(child_id) or teacher_id = auth.uid() or is_admin());
create policy "reports write" on reports for insert with check (teacher_id = auth.uid() and teaches(child_id));

create policy "recitations read" on recitations for select using (is_parent_of(child_id) or teaches(child_id) or is_admin());
create policy "recitations add" on recitations for insert with check (is_parent_of(child_id));
create policy "recitations review" on recitations for update using (teaches(child_id));

create policy "rewards" on rewards for all using (is_parent_of(child_id) or teaches(child_id)) with check (is_parent_of(child_id) or teaches(child_id));

create policy "own subscription" on subscriptions for select using (parent_id = auth.uid() or is_admin());
create policy "change plan" on subscriptions for update using (parent_id = auth.uid() or is_admin());

create policy "own payouts" on payouts for select using (teacher_id = auth.uid() or is_admin());
create policy "request payout" on payouts for insert with check (teacher_id = auth.uid() and status = 'requested');
create policy "admin pays" on payouts for update using (is_admin());

create policy "safety insert" on safety_reports for insert with check (reporter_id = auth.uid());
create policy "safety read" on safety_reports for select using (reporter_id = auth.uid() or is_admin());
create policy "safety admin" on safety_reports for update using (is_admin());

-- ---------- Stockage ----------
insert into storage.buckets (id, name, public) values ('recitations', 'recitations', false) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('teacher-docs', 'teacher-docs', false) on conflict do nothing;

create policy "parent uploads recitation" on storage.objects for insert
  with check (bucket_id = 'recitations' and is_parent_of(((storage.foldername(name))[1])::uuid));
create policy "read recitation" on storage.objects for select
  using (bucket_id = 'recitations' and (is_parent_of(((storage.foldername(name))[1])::uuid) or teaches(((storage.foldername(name))[1])::uuid) or is_admin()));
create policy "teacher uploads own docs" on storage.objects for insert
  with check (bucket_id = 'teacher-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read teacher docs" on storage.objects for select
  using (bucket_id = 'teacher-docs' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));

-- Temps réel : la classe virtuelle synchronise le verset montré via les canaux "broadcast" de Realtime,
-- les comptes-rendus et réservations via les changements de tables.
alter publication supabase_realtime add table public.bookings, public.reports, public.ayah_evaluations;
