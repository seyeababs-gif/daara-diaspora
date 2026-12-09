-- Daara Diaspora : enseignants bénévoles (cours gratuits)
alter table public.teachers add column if not exists volunteer boolean not null default false;
alter table public.bookings add column if not exists is_free boolean not null default false;

-- À la réservation : le cours est gratuit si l'enseignant est bénévole,
-- et un élève ne peut pas avoir plus de 2 cours gratuits à venir (pour partager les bénévoles).
create or replace function public.mark_free_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select volunteer into new.is_free from teachers where id = new.teacher_id;
  new.is_free := coalesce(new.is_free, false);
  if new.is_free and (select count(*) from bookings where child_id = new.child_id and is_free and status = 'booked' and starts_at > now()) >= 2 then
    raise exception 'free limit reached';
  end if;
  return new;
end $$;
drop trigger if exists mark_free_booking on public.bookings;
create trigger mark_free_booking before insert on public.bookings for each row execute function public.mark_free_booking();

-- Une famille ne peut pas modifier elle-même le caractère gratuit d'un cours.
create or replace function public.guard_free_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_free <> old.is_free and not is_admin() then raise exception 'not allowed'; end if;
  return new;
end $$;
drop trigger if exists guard_free_flag on public.bookings;
create trigger guard_free_flag before update on public.bookings for each row execute function public.guard_free_flag();
