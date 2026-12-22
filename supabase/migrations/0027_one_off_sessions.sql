-- Cours ponctuels : en plus des horaires de chaque semaine ({weekday, start_minute_utc}), un cours peut avoir
-- des séances à une date précise ({at: instant UTC}). Une réservation est acceptée si elle tombe sur l'un ou l'autre.
create or replace function public.apply_offer() returns trigger
 language plpgsql security definer set search_path to 'public'
as $function$
declare o offers; adult boolean; n int;
begin
  if new.offer_id is null then raise exception 'offer required'; end if;
  select * into o from offers where id = new.offer_id and active;
  if not found then raise exception 'offer not available'; end if;
  if not exists (select 1 from jsonb_array_elements(o.slots) s
    where (s ? 'at' and (s->>'at')::timestamptz = new.starts_at)
       or (not (s ? 'at')
           and (s->>'weekday')::int = extract(dow from new.starts_at at time zone 'UTC')::int
           and (s->>'start_minute_utc')::int = (extract(hour from new.starts_at at time zone 'UTC') * 60 + extract(minute from new.starts_at at time zone 'UTC'))::int))
  then raise exception 'slot not in offer'; end if;
  select is_adult into adult from children where id = new.child_id;
  if o.audience = 'enfants' and adult then raise exception 'children only'; end if;
  if o.audience = 'adultes' and not coalesce(adult, false) then raise exception 'adults only'; end if;
  new.teacher_id := o.teacher_id; new.subject := o.subject; new.duration_min := o.duration_min;
  new.is_free := o.free; new.is_group := o.free and o.visibility = 'public';
  new.price_eur := case when o.free then 0 else round(o.price_hour * o.duration_min / 60.0, 2) end;
  new.fee_eur := round(new.price_eur * 0.10, 2);
  new.net_eur := new.price_eur - new.fee_eur;
  new.payment_status := case when o.free then 'none' else 'pending' end;
  if new.is_group then
    perform pg_advisory_xact_lock(hashtext(o.id::text || new.starts_at::text));
    select count(*) into n from bookings where offer_id = o.id and starts_at = new.starts_at and status <> 'cancelled';
    if n >= o.capacity then raise exception 'group full'; end if;
    new.room := 'g' || substr(md5(o.id::text || new.starts_at::text), 1, 17);
    new.focus_surah := null;
  end if;
  return new;
end $function$;
