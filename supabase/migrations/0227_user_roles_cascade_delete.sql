-- Role grants follow their account. With `on delete set null`, deleting a user
-- outside delete_my_account (dashboard, admin API) left active grants with no
-- owner; they surfaced as a nameless staff entry holding every orphaned role.
-- The audit trail for grants and revokes lives in moderation_actions, so
-- dropping the rows loses no history.

delete from public.user_roles where user_id is null;

alter table public.user_roles
  drop constraint user_roles_user_id_fkey,
  add constraint user_roles_user_id_fkey
    foreign key (user_id) references public.profiles(id) on delete cascade,
  alter column user_id set not null;
