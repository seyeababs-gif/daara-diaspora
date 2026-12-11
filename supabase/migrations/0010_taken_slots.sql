-- Créneaux déjà réservés, tous élèves confondus : seulement l'enseignant et l'heure,
-- sans aucune information sur l'élève. Permet d'afficher un créneau pris comme indisponible.
create or replace function public.taken_slots()
returns table (teacher_id uuid, starts_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.teacher_id, b.starts_at from public.bookings b
  where b.status <> 'cancelled' and b.starts_at > now() - interval '1 hour';
$$;
revoke all on function public.taken_slots() from public;
grant execute on function public.taken_slots() to anon, authenticated;
