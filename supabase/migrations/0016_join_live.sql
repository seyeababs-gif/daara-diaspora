-- Alkabirou : on peut rejoindre un cours public en direct pendant qu'il a lieu (depuis le fil « En direct »).
-- Les autres cours se réservent toujours au moins 1 h à l'avance.
create or replace function public.check_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare adult boolean; live_open boolean;
begin
  if tg_op = 'INSERT' then
    select o.free and o.visibility = 'public' and o.active and now() < new.starts_at + make_interval(mins => o.duration_min)
      into live_open from offers o where o.id = new.offer_id;
    if new.starts_at < now() + interval '1 hour' and not coalesce(live_open, false) then raise exception 'slot too soon'; end if;
    if not exists (select 1 from teachers where id = new.teacher_id and verified) then raise exception 'teacher not verified'; end if;
    select is_adult into adult from children where id = new.child_id and parent_id = new.parent_id;
    if adult is null then raise exception 'not your learner'; end if;
    if adult and not exists (select 1 from teachers where id = new.teacher_id and teaches_adults) then raise exception 'teacher does not teach adults'; end if;
    if not adult and not exists (select 1 from teachers where id = new.teacher_id and teaches_children) then raise exception 'teacher does not teach children'; end if;
  end if;
  return new;
end $$;
