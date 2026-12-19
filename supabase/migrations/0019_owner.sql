-- Propriétaire : personne ne peut changer son rôle ni le bloquer (sauf depuis le tableau de bord Supabase).
-- Seul lui voit la commission. Les administrateurs ont aussi un espace enseignant et un espace élève.
-- (appliquée le 19/12/2026 ; voir le détail des fonctions dans la base : is_owner, ensure_admin_spaces,
--  guard_privileges, admin_set_role, admin_block, admin_users (+ colonne owner), owner_commission)
create table if not exists public.app_owner (id uuid primary key references auth.users(id) on delete restrict);
alter table public.app_owner enable row level security;
insert into public.app_owner (id) select id from auth.users where email = 'seye.babacar90@gmail.com' on conflict do nothing;
