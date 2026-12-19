-- Administrateur : voit tous les comptes, change les rôles, bloque/débloque, confirme un e-mail ; gère offres et disponibilités.
create or replace function public.admin_users()
returns table (id uuid, email text, full_name text, role text, provider text, created_at timestamptz, last_sign_in_at timestamptz, banned boolean, confirmed boolean)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return query
    select u.id, u.email::text, p.full_name, p.role, coalesce(u.raw_app_meta_data->>'provider', 'email'),
           u.created_at, u.last_sign_in_at, coalesce(u.banned_until > now(), false), u.email_confirmed_at is not null
    from auth.users u left join profiles p on p.id = u.id
    order by u.created_at desc;
end $$;

create or replace function public.admin_set_role(uid uuid, new_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if uid = auth.uid() then raise exception 'Vous ne pouvez pas changer votre propre rôle.'; end if;
  if new_role not in ('student', 'teacher', 'admin') then raise exception 'rôle inconnu'; end if;
  update profiles set role = new_role where id = uid;
  if new_role = 'teacher' then insert into teachers (id) values (uid) on conflict (id) do nothing; end if;
  if new_role = 'student' then
    insert into subscriptions (parent_id, plan) values (uid, 'adulte_regulier') on conflict (parent_id) do nothing;
    if not exists (select 1 from children where parent_id = uid and is_adult) then
      insert into children (parent_id, first_name, is_adult, level, goal, avatar_color)
      select uid, left(coalesce(nullif(split_part(full_name, ' ', 1), ''), 'Moi'), 40), true, 'lecture', 'lecture', '#2c6e91' from profiles where id = uid;
    end if;
  end if;
end $$;

create or replace function public.admin_block(uid uuid, blocked boolean)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if uid = auth.uid() then raise exception 'Vous ne pouvez pas bloquer votre propre compte.'; end if;
  update auth.users set banned_until = case when blocked then 'infinity'::timestamptz else null end where id = uid;
  if blocked then delete from auth.sessions where user_id = uid; end if;
end $$;

create or replace function public.admin_confirm_email(uid uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = uid;
end $$;

revoke all on function public.admin_users(), public.admin_set_role(uuid, text), public.admin_block(uuid, boolean), public.admin_confirm_email(uuid) from public, anon;
grant execute on function public.admin_users(), public.admin_set_role(uuid, text), public.admin_block(uuid, boolean), public.admin_confirm_email(uuid) to authenticated;

create policy "admin manages offers" on public.offers for all using (is_admin()) with check (is_admin());
create policy "admin manages availability" on public.availability for all using (is_admin()) with check (is_admin());
