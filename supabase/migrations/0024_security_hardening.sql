-- Sécurité (19/12/2026) — appliquée en deux migrations : 0024_security_hardening et 0025_profiles_columns.
-- 1) teacher_private (payout_method, payout_account, id_document_path) : lisible par l'enseignant et l'équipe seulement ;
--    colonnes supprimées de teachers (fiche publique).
-- 2) guard_booking_status : seul l'enseignant (ou l'équipe) marque un cours « fait » ; l'élève peut seulement annuler.
-- 3) guard_subscription : l'utilisateur ne peut pas modifier l'état de paiement de son abonnement.
-- 4) profiles : seules les colonnes id, role, full_name, timezone, created_at sont lisibles depuis le site.
create table if not exists public.teacher_private (
  id uuid primary key references public.teachers(id) on delete cascade,
  payout_method text, payout_account text, id_document_path text
);
alter table public.teacher_private enable row level security;
revoke select on public.profiles from anon, authenticated;
grant select (id, role, full_name, timezone, created_at) on public.profiles to anon, authenticated;
