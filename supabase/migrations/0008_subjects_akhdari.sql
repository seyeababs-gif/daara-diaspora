-- Daara Diaspora : matières (Coran, Al-Akhdari)
alter table public.teachers add column if not exists subjects text[] not null default '{coran}';
alter table public.bookings add column if not exists subject text not null default 'coran' check (subject in ('coran','akhdari'));
alter table public.children drop constraint if exists children_goal_check;
alter table public.children add constraint children_goal_check check (goal in ('lecture','tajwid','amma','essentielles','ijaza','akhdari'));

-- On ne peut réserver une matière qu'avec un enseignant qui l'enseigne.
create or replace function public.check_subject() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from teachers where id = new.teacher_id and new.subject = any(subjects)) then
    raise exception 'teacher does not teach this subject';
  end if;
  return new;
end $$;
drop trigger if exists check_subject on public.bookings;
create trigger check_subject before insert on public.bookings for each row execute function public.check_subject();
revoke execute on function public.check_subject() from public, anon, authenticated;
