-- Alkabirou : cours proposés par les enseignants (gratuits ou payants), commission de 5 % sur les cours payants.
-- Un cours payant est toujours en tête-à-tête ; un cours gratuit peut être en tête-à-tête ou en groupe ouvert (8 places au plus).
-- Le prix, la commission, le format et la salle sont calculés ici, côté serveur : le navigateur ne peut pas les choisir.

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers on delete cascade,
  title text check (char_length(title) <= 70),
  description text check (char_length(description) <= 300),
  level text not null check (level in ('qaida','lecture','tajwid','hifz','revision','akhdari')),
  subject text not null default 'coran' check (subject in ('coran','akhdari')),
  audience text not null default 'adultes' check (audience in ('adultes','enfants','tous')),
  gender text not null default 'mixte' check (gender in ('mixte','femmes','hommes')),
  languages text[] not null check (cardinality(languages) between 1 and 12),
  free boolean not null default false,
  price_hour numeric(7,2) not null default 0,
  duration_min int not null default 45 check (duration_min in (30,45,60,90)),
  visibility text not null default 'private' check (visibility in ('private','public')),
  capacity int not null default 1,
  slots jsonb not null default '[]' check (jsonb_typeof(slots) = 'array' and jsonb_array_length(slots) between 1 and 40),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint offer_price check ((free and price_hour = 0) or (not free and price_hour between 3 and 200)),
  constraint offer_format check ((visibility = 'private' and capacity = 1) or (visibility = 'public' and free and capacity between 2 and 8)),
  constraint offer_subject check (subject = case when level = 'akhdari' then 'akhdari' else 'coran' end)
);
create index if not exists offers_teacher on public.offers(teacher_id);
alter table public.offers enable row level security;
drop policy if exists "offers visible" on public.offers;
create policy "offers visible" on public.offers for select
  using ((active and exists (select 1 from public.teachers t where t.id = offers.teacher_id and t.verified)) or teacher_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "teacher manages own offers" on public.offers;
create policy "teacher manages own offers" on public.offers for all
  using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()));

alter table public.bookings
  add column if not exists offer_id uuid references public.offers on delete set null,
  add column if not exists is_group boolean not null default false,
  add column if not exists price_eur numeric(7,2) not null default 0,
  add column if not exists fee_eur numeric(7,2) not null default 0,
  add column if not exists net_eur numeric(7,2) not null default 0,
  add column if not exists payment_status text not null default 'none' check (payment_status in ('none','pending','paid','refunded'));
create index if not exists bookings_offer on public.bookings(offer_id, starts_at);

-- Une séance en tête-à-tête par horaire ; en groupe, plusieurs élèves, mais chacun une seule fois.
drop index if exists public.bookings_no_double;
create unique index if not exists bookings_one_per_slot on public.bookings(teacher_id, starts_at) where status <> 'cancelled' and not is_group;
create unique index if not exists bookings_child_once on public.bookings(offer_id, starts_at, child_id) where status <> 'cancelled';

-- Ces règles sont remplacées par celles du cours réservé.
drop trigger if exists mark_free_booking on public.bookings;
drop trigger if exists check_subject on public.bookings;
drop trigger if exists guard_free_flag on public.bookings;

-- À la réservation : tout vient du cours (enseignant, matière, durée, prix, format, salle).
create or replace function public.apply_offer() returns trigger
language plpgsql security definer set search_path = public as $$
declare o offers; adult boolean; n int;
begin
  if new.offer_id is null then raise exception 'offer required'; end if;
  select * into o from offers where id = new.offer_id and active;
  if not found then raise exception 'offer not available'; end if;
  if not exists (select 1 from jsonb_array_elements(o.slots) s
    where (s->>'weekday')::int = extract(dow from new.starts_at at time zone 'UTC')::int
      and (s->>'start_minute_utc')::int = (extract(hour from new.starts_at at time zone 'UTC') * 60 + extract(minute from new.starts_at at time zone 'UTC'))::int)
  then raise exception 'slot not in offer'; end if;
  select is_adult into adult from children where id = new.child_id;
  if o.audience = 'enfants' and adult then raise exception 'children only'; end if;
  if o.audience = 'adultes' and not coalesce(adult, false) then raise exception 'adults only'; end if;
  new.teacher_id := o.teacher_id; new.subject := o.subject; new.duration_min := o.duration_min;
  new.is_free := o.free; new.is_group := o.free and o.visibility = 'public';
  new.price_eur := case when o.free then 0 else round(o.price_hour * o.duration_min / 60.0, 2) end;
  new.fee_eur := round(new.price_eur * 0.05, 2);
  new.net_eur := new.price_eur - new.fee_eur;
  -- Sans prestataire de paiement branché, un cours payant reste « en attente de paiement ».
  new.payment_status := case when o.free then 'none' else 'pending' end;
  if new.is_group then
    perform pg_advisory_xact_lock(hashtext(o.id::text || new.starts_at::text));
    select count(*) into n from bookings where offer_id = o.id and starts_at = new.starts_at and status <> 'cancelled';
    if n >= o.capacity then raise exception 'group full'; end if;
    new.room := 'g' || substr(md5(o.id::text || new.starts_at::text), 1, 17);
    new.focus_surah := null;
  elsif o.free then
    if (select count(*) from bookings where child_id = new.child_id and is_free and not is_group and status = 'booked' and starts_at > now()) >= 2 then
      raise exception 'free limit reached'; end if;
  end if;
  return new;
end $$;
drop trigger if exists apply_offer on public.bookings;
create trigger apply_offer before insert on public.bookings for each row execute function public.apply_offer();

-- Après la réservation, personne (sauf l'équipe) ne change le prix ni le cours ;
-- une annulation rembourse un cours payé si elle vient de l'enseignant ou arrive au moins 24 h avant.
create or replace function public.guard_booking_money() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_admin() then return new; end if;
  if (new.price_eur, new.fee_eur, new.net_eur, new.is_free, new.is_group, new.offer_id, new.teacher_id, new.starts_at, new.room)
     is distinct from (old.price_eur, old.fee_eur, old.net_eur, old.is_free, old.is_group, old.offer_id, old.teacher_id, old.starts_at, old.room)
  then raise exception 'not allowed'; end if;
  if new.payment_status is distinct from old.payment_status and not (new.status = 'cancelled' and new.payment_status = 'refunded') then raise exception 'not allowed'; end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' and not old.is_free then
    if auth.uid() <> old.teacher_id and old.starts_at - now() < interval '24 hours' then raise exception 'late cancel'; end if;
    if old.payment_status = 'paid' then new.payment_status := 'refunded'; end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_booking_money on public.bookings;
create trigger guard_booking_money before update on public.bookings for each row execute function public.guard_booking_money();

-- Places prises par séance, tous élèves confondus, sans rien dire des élèves.
create or replace function public.seats_taken()
returns table (offer_id uuid, starts_at timestamptz, n int)
language sql stable security definer set search_path = public as $$
  select b.offer_id, b.starts_at, count(*)::int from public.bookings b
  where b.status <> 'cancelled' and b.offer_id is not null and b.starts_at > now() - interval '1 hour'
  group by b.offer_id, b.starts_at;
$$;
revoke all on function public.seats_taken() from public;
grant execute on function public.seats_taken() to anon, authenticated;
revoke execute on function public.apply_offer() from public, anon, authenticated;
revoke execute on function public.guard_booking_money() from public, anon, authenticated;
