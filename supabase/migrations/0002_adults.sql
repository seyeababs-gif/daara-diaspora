-- Daara Diaspora : élèves adultes
-- Un élève adulte a le rôle "student". À l'inscription, on lui crée un profil d'apprenant
-- (ligne dans "children" avec is_adult = true) dont il est lui-même le responsable.
-- Toute la logique existante (réservations, progression, révisions, récitations, sécurité) s'applique donc telle quelle.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('parent','teacher','admin','student'));

alter table public.children add column if not exists is_adult boolean not null default false;
alter table public.children add column if not exists goal text check (goal in ('lecture','tajwid','amma','essentielles','ijaza'));
alter table public.children drop constraint if exists children_birth_year_check;
alter table public.children add constraint children_birth_year_check check (birth_year between 1920 and 2030);

alter table public.teachers add column if not exists teaches_children boolean not null default true;
alter table public.teachers add column if not exists teaches_adults boolean not null default true;

alter table public.subscriptions drop constraint if exists subscriptions_plan_check;
alter table public.subscriptions add constraint subscriptions_plan_check
  check (plan in ('decouverte','regulier','hifz','adulte_essentiel','adulte_regulier','adulte_intensif'));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(new.raw_user_meta_data->>'role', 'parent');
  n text := coalesce(new.raw_user_meta_data->>'full_name', '');
  g text := new.raw_user_meta_data->>'goal';
begin
  if r not in ('parent','teacher','student') then r := 'parent'; end if;
  if g is not null and g not in ('lecture','tajwid','amma','essentielles','ijaza') then g := null; end if;
  insert into profiles (id, role, full_name, timezone)
  values (new.id, r, n, coalesce(new.raw_user_meta_data->>'timezone', 'Europe/Paris'));
  if r = 'teacher' then insert into teachers (id) values (new.id); end if;
  if r = 'parent' then insert into subscriptions (parent_id) values (new.id); end if;
  if r = 'student' then
    insert into subscriptions (parent_id, plan) values (new.id, 'adulte_regulier');
    insert into children (parent_id, first_name, is_adult, level, goal, avatar_color)
    values (new.id, coalesce(nullif(split_part(n, ' ', 1), ''), 'Moi'), true, 'lecture', coalesce(g, 'lecture'), '#2c6e91');
  end if;
  return new;
end $$;

-- Un compte parent ne peut pas créer de profil adulte, et un élève adulte n'ajoute pas d'enfant.
create or replace function public.guard_child() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  -- auth.uid() est vide quand c'est le système (inscription) qui crée le profil d'apprenant.
  if auth.uid() is null or is_admin() then return new; end if;
  select role into r from profiles where id = auth.uid();
  if tg_op = 'INSERT' and (new.is_adult or r = 'student') then raise exception 'not allowed'; end if;
  if tg_op = 'UPDATE' and new.is_adult <> old.is_adult then raise exception 'not allowed'; end if;
  return new;
end $$;
drop trigger if exists guard_child on public.children;
create trigger guard_child before insert or update on public.children for each row execute function public.guard_child();

-- Réservation : l'enseignant doit accepter ce public (enfants ou adultes).
create or replace function public.check_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare adult boolean;
begin
  if tg_op = 'INSERT' then
    if new.starts_at < now() + interval '1 hour' then raise exception 'slot too soon'; end if;
    if not exists (select 1 from teachers where id = new.teacher_id and verified) then raise exception 'teacher not verified'; end if;
    select is_adult into adult from children where id = new.child_id and parent_id = new.parent_id;
    if adult is null then raise exception 'not your learner'; end if;
    if adult and not exists (select 1 from teachers where id = new.teacher_id and teaches_adults) then raise exception 'teacher does not teach adults'; end if;
    if not adult and not exists (select 1 from teachers where id = new.teacher_id and teaches_children) then raise exception 'teacher does not teach children'; end if;
  end if;
  return new;
end $$;
