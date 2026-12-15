-- Alkabirou : à l'inscription, le parcours « Al-Akhdari » est accepté et le prénom est limité à 40 caractères.
create or replace function public.handle_new_user() returns trigger
 language plpgsql security definer set search_path to 'public'
as $function$
declare
  r text := coalesce(new.raw_user_meta_data->>'role', 'parent');
  n text := left(btrim(coalesce(new.raw_user_meta_data->>'full_name', '')), 120);
  g text := new.raw_user_meta_data->>'goal';
begin
  if r not in ('parent','teacher','student') then r := 'parent'; end if;
  if g is not null and g not in ('lecture','tajwid','amma','essentielles','ijaza','akhdari') then g := null; end if;
  insert into profiles (id, role, full_name, timezone)
  values (new.id, r, n, coalesce(new.raw_user_meta_data->>'timezone', 'Europe/Paris'));
  if r = 'teacher' then insert into teachers (id) values (new.id); end if;
  if r = 'parent' then insert into subscriptions (parent_id) values (new.id); end if;
  if r = 'student' then
    insert into subscriptions (parent_id, plan) values (new.id, 'adulte_regulier');
    insert into children (parent_id, first_name, is_adult, level, goal, avatar_color)
    values (new.id, left(coalesce(nullif(split_part(n, ' ', 1), ''), 'Moi'), 40), true, 'lecture', coalesce(g, 'lecture'), '#2c6e91');
  end if;
  return new;
end $function$;
