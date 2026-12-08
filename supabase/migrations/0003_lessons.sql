-- Daara Diaspora : suivi des leçons intégrées (cours de lecture et de tajwid)
create table if not exists public.lesson_progress (
  child_id uuid not null references public.children on delete cascade,
  lesson_id text not null check (char_length(lesson_id) between 1 and 40),
  score int not null default 0 check (score between 0 and 100),
  passed boolean not null default false,
  completed_at timestamptz not null default now(),
  primary key (child_id, lesson_id)
);
alter table public.lesson_progress enable row level security;
-- Le parent (ou l'élève adulte) fait les leçons ; l'enseignant de l'apprenant peut les consulter.
create policy "lesson read" on public.lesson_progress for select using (is_parent_of(child_id) or teaches(child_id) or is_admin());
create policy "lesson write" on public.lesson_progress for insert with check (is_parent_of(child_id));
create policy "lesson update" on public.lesson_progress for update using (is_parent_of(child_id));
