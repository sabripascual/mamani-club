-- =============================================================================
-- MAMANÍ CLUB · Migración 0026 · Permiso de "Enviar ahora" para moderadoras
--
-- Las moderadoras pueden mandar notificaciones manuales solo si una admin les da el
-- permiso. El permiso vive en su propia tabla (no en profiles): así nadie puede dárselo
-- editando su perfil. Darlo o quitarlo, y cada envío manual, quedan en la auditoría.
-- =============================================================================
begin;

create table if not exists public.moderator_permissions (
  member_id      uuid primary key references public.profiles(id) on delete cascade,
  can_broadcast  boolean not null default false,
  updated_at     timestamptz not null default now(),
  updated_by     uuid references public.profiles(id)
);
alter table public.moderator_permissions enable row level security;
revoke all on public.moderator_permissions from anon, authenticated;
grant select on public.moderator_permissions to authenticated;
create policy "ven su permiso o las admins" on public.moderator_permissions for select to authenticated
  using (public.is_admin() or member_id = auth.uid());

/** Solo una admin da o quita el permiso (y solo a moderadoras). */
create or replace function public.admin_set_moderator_permission(p_member uuid, p_can_broadcast boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before boolean;
begin
  if not public.is_admin() then raise exception 'Solo una administradora puede hacer esto' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = p_member and role::text = 'moderator' and status = 'active') then
    raise exception 'Solo se le puede dar este permiso a una moderadora activa';
  end if;
  select can_broadcast into v_before from public.moderator_permissions where member_id = p_member;
  insert into public.moderator_permissions (member_id, can_broadcast, updated_at, updated_by)
  values (p_member, p_can_broadcast, now(), auth.uid())
  on conflict (member_id) do update set can_broadcast = excluded.can_broadcast, updated_at = now(), updated_by = auth.uid();
  if v_before is distinct from p_can_broadcast then
    insert into public.audit_log (actor_id, entity, entity_id, action, old_values, new_values)
    values (auth.uid(), 'moderator_permissions', p_member::text, 'moderator_permission_changed',
      jsonb_build_object('puede_enviar_ahora', coalesce(v_before, false)), jsonb_build_object('puede_enviar_ahora', p_can_broadcast));
  end if;
end $$;
revoke execute on function public.admin_set_moderator_permission(uuid, boolean) from public, anon;
grant execute on function public.admin_set_moderator_permission(uuid, boolean) to authenticated;

/** ¿Puede mandar notificaciones manuales? Admin siempre; moderadora con permiso. */
create or replace function public.can_broadcast()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.profiles p join public.moderator_permissions m on m.member_id = p.id
    where p.id = auth.uid() and p.status = 'active' and p.role::text = 'moderator' and m.can_broadcast
  );
$$;
revoke execute on function public.can_broadcast() from public, anon;
grant execute on function public.can_broadcast() to authenticated;

/** Deja en la auditoría un envío manual (lo llama el servidor después de mandar). */
create or replace function public.log_broadcast(p_title text, p_body text, p_recipients int, p_sent int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_broadcast() then raise exception 'No tenés permiso para enviar notificaciones' using errcode = '42501'; end if;
  insert into public.audit_log (actor_id, entity, entity_id, action, new_values)
  values (auth.uid(), 'notification_broadcast', auth.uid()::text, 'notification_broadcast',
    jsonb_build_object('titulo', left(p_title, 80), 'texto', left(p_body, 200), 'destinatarias', p_recipients, 'llegaron', p_sent));
end $$;
revoke execute on function public.log_broadcast(text, text, int, int) from public, anon;
grant execute on function public.log_broadcast(text, text, int, int) to authenticated;

commit;

-- Fin de la migración 0026.
