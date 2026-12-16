-- Alkabirou : fil « En direct ». Liste les cours publics en cours (ou qui commencent dans 10 minutes),
-- avec leur salle, pour que chacun puisse écouter un aperçu puis rejoindre.
-- Seuls les cours publics gratuits d'enseignants validés apparaissent ; aucune donnée d'élève n'est renvoyée.
create or replace function public.live_now()
returns table (offer_id uuid, title text, level text, languages text[], teacher_id uuid, teacher_name text, teacher_color text,
               room text, starts_at timestamptz, duration_min int, booked int, capacity int)
language sql stable security definer set search_path = public as $$
  select o.id, o.title, o.level, o.languages, o.teacher_id, p.full_name, t.color,
         min(b.room), b.starts_at, o.duration_min, count(*)::int, o.capacity
  from bookings b
  join offers o on o.id = b.offer_id
  join teachers t on t.id = o.teacher_id and t.verified
  join profiles p on p.id = o.teacher_id
  where b.is_group and b.status <> 'cancelled' and o.active and o.visibility = 'public'
    and b.starts_at <= now() + interval '10 minutes'
    and b.starts_at + make_interval(mins => o.duration_min) > now()
  group by o.id, p.full_name, t.color, b.starts_at
  order by count(*) desc, b.starts_at;
$$;
revoke all on function public.live_now() from public;
grant execute on function public.live_now() to anon, authenticated;
