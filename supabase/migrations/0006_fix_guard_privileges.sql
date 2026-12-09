-- Correctif : la vérification ne lit plus le champ "role" sur la table des enseignants (qui n'en a pas),
-- ce qui empêchait un enseignant de modifier son profil. Autorise aussi l'éditeur SQL (premier administrateur).
create or replace function public.guard_privileges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin() then return new; end if;
  if tg_table_name = 'profiles' then
    if new.role <> old.role then raise exception 'role change not allowed'; end if;
  elsif tg_table_name = 'teachers' then
    if new.verified <> old.verified or new.verified_at is distinct from old.verified_at then raise exception 'verification is admin-only'; end if;
  end if;
  return new;
end $$;
