-- Les modifications faites depuis l'éditeur SQL de Supabase (sans utilisateur connecté) sont autorisées :
-- c'est ainsi que l'on nomme le premier administrateur.
create or replace function public.guard_free_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.is_free <> old.is_free and not is_admin() then raise exception 'not allowed'; end if;
  return new;
end $$;
