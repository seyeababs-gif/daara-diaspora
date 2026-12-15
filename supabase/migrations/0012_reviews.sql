-- Alkabirou : avis des élèves sur les enseignants.
-- Seul un élève (ou son parent) ayant un cours terminé avec l'enseignant depuis 30 jours au plus peut publier un avis ;
-- un avis par élève et par enseignant ; le nom affiché est calculé ici ; l'enseignant ne peut écrire que sa réponse ;
-- seule l'équipe masque un avis signalé.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers on delete cascade,
  child_id uuid not null references public.children on delete cascade,
  parent_id uuid not null references public.profiles on delete cascade,
  author_name text not null default '',
  rating int not null check (rating between 1 and 5),
  criteria jsonb not null default '{}' check (jsonb_typeof(criteria) = 'object'),
  comment text not null default '' check (char_length(comment) <= 600),
  reply text not null default '' check (char_length(reply) <= 500),
  replied_at timestamptz,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, child_id)
);
create index if not exists reviews_teacher on public.reviews(teacher_id);

create table if not exists public.review_flags (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews on delete cascade,
  user_id uuid not null references public.profiles on delete cascade default auth.uid(),
  reason text not null check (char_length(reason) <= 100),
  handled boolean not null default false,
  created_at timestamptz not null default now(),
  unique (review_id, user_id)
);

alter table public.reviews enable row level security;
alter table public.review_flags enable row level security;

drop policy if exists "reviews readable" on public.reviews;
create policy "reviews readable" on public.reviews for select
  using (not hidden or parent_id = (select auth.uid()) or teacher_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "reviews by students" on public.reviews;
create policy "reviews by students" on public.reviews for insert to authenticated with check (parent_id = (select auth.uid()));
drop policy if exists "reviews edited" on public.reviews;
create policy "reviews edited" on public.reviews for update to authenticated
  using (parent_id = (select auth.uid()) or teacher_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "reviews deleted" on public.reviews;
create policy "reviews deleted" on public.reviews for delete to authenticated using (parent_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "flag a review" on public.review_flags;
create policy "flag a review" on public.review_flags for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "flags for admins" on public.review_flags;
create policy "flags for admins" on public.review_flags for select using ((select public.is_admin()) or user_id = (select auth.uid()));
drop policy if exists "admins handle flags" on public.review_flags;
create policy "admins handle flags" on public.review_flags for update using ((select public.is_admin()));

create or replace function public.guard_review() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_first text; v_last text; v_adult boolean; v_full text;
begin
  if is_admin() then return new; end if;
  if tg_op = 'UPDATE' and auth.uid() = old.teacher_id and auth.uid() <> old.parent_id then
    -- L'enseignant ne touche qu'à sa réponse.
    if (new.rating, new.criteria, new.comment, new.hidden, new.author_name, new.teacher_id, new.child_id, new.parent_id)
       is distinct from (old.rating, old.criteria, old.comment, old.hidden, old.author_name, old.teacher_id, old.child_id, old.parent_id)
    then raise exception 'not allowed'; end if;
    new.reply := btrim(new.reply);
    new.replied_at := case when new.reply = '' then null else now() end;
    return new;
  end if;
  -- L'auteur : il faut un cours terminé avec cet enseignant, il y a 30 jours au plus.
  if new.parent_id <> auth.uid() or not exists (
    select 1 from bookings b join children c on c.id = b.child_id
    where b.teacher_id = new.teacher_id and b.child_id = new.child_id and c.parent_id = auth.uid()
      and b.status = 'done' and b.starts_at > now() - interval '30 days')
  then raise exception 'review not allowed'; end if;
  select c.first_name, c.is_adult, p.full_name into v_first, v_adult, v_full
    from children c join profiles p on p.id = c.parent_id where c.id = new.child_id;
  v_last := nullif(btrim(regexp_replace(coalesce(v_full, ''), '^\S+\s*', '')), '');
  if v_adult then v_first := split_part(btrim(coalesce(v_full, '')), ' ', 1); end if;
  new.author_name := coalesce(nullif(v_first, ''), 'Élève') || coalesce(' ' || upper(left(v_last, 1)) || '.', '');
  new.criteria := coalesce((select jsonb_object_agg(k, v::int) from jsonb_each_text(new.criteria) e(k, v)
    where k in ('pedagogie','patience','tajwid','ponctualite') and v ~ '^[1-5]$'), '{}');
  new.comment := btrim(new.comment);
  new.updated_at := now();
  if tg_op = 'INSERT' then new.reply := ''; new.replied_at := null; new.hidden := false;
  else new.reply := old.reply; new.replied_at := old.replied_at; new.hidden := old.hidden; new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists guard_review on public.reviews;
create trigger guard_review before insert or update on public.reviews for each row execute function public.guard_review();
revoke execute on function public.guard_review() from public, anon, authenticated;

-- Moyenne et nombre d'avis visibles par enseignant (pour le catalogue).
create or replace function public.teacher_ratings()
returns table (teacher_id uuid, n int, avg numeric)
language sql stable security definer set search_path = public as $$
  select teacher_id, count(*)::int, round(avg(rating)::numeric, 2) from public.reviews where not hidden group by teacher_id;
$$;
revoke all on function public.teacher_ratings() from public;
grant execute on function public.teacher_ratings() to anon, authenticated;
