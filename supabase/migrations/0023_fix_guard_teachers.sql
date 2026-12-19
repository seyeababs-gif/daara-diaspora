-- Correctif : le garde-fou lisait new.role aussi sur la table teachers (qui n'a pas cette colonne),
-- ce qui empêchait de valider un enseignant ou de modifier une fiche enseignant.
create or replace function public.guard_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_table_name = 'profiles' then
    if new.role <> old.role and owner_raw(old.id) then raise exception 'Action impossible sur ce compte.'; end if;
  end if;
  if is_admin() then return new; end if;
  if tg_table_name = 'profiles' then
    if new.role <> old.role then raise exception 'role change not allowed'; end if;
  elsif tg_table_name = 'teachers' then
    if new.verified <> old.verified or new.verified_at is distinct from old.verified_at then raise exception 'verification is admin-only'; end if;
  end if;
  return new;
end $$;
