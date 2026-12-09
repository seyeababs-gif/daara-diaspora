-- Les fonctions de déclencheur ne doivent pas être appelables depuis l'API. Les déclencheurs continuent de fonctionner.
revoke execute on function public.check_booking(), public.guard_child(), public.guard_free_flag(), public.guard_privileges(),
  public.handle_new_user(), public.mark_free_booking(), public.new_child_rewards() from public, anon, authenticated;
-- is_admin, is_parent_of et teaches restent appelables : les règles de sécurité (RLS) les utilisent,
-- et elles ne renvoient qu'un oui/non sur l'utilisateur connecté lui-même.
