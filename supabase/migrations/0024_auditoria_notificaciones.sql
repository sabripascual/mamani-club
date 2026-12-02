-- =============================================================================
-- MAMANÍ CLUB · Migración 0024 · Auditoría de los cambios en notificaciones
--
--  1. Cada cambio de un tipo de notificación (interruptor, hora, reglas, no molestar)
--     queda en la auditoría con quién lo hizo y qué había antes y después.
--  2. Cuando el sistema anota qué frase usó por última vez (last_sent_at) no se
--     registra: era ruido en la auditoría.
-- Las frases y las categorías ya se auditaban (triggers audit_notification_messages y
-- audit_categories). La auditoría solo la leen las admins.
-- Correr después de la 0023.
-- =============================================================================
begin;

create or replace function public.set_notification_setting(p_key text, p_enabled boolean, p_send_time text, p_params jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_after jsonb;
begin
  if not public.can_moderate() then raise exception 'Solo una admin o moderadora puede hacer esto' using errcode = '42501'; end if;
  if p_send_time is not null and p_send_time !~ '^([01][0-9]|2[0-3]):(00|30)$' then raise exception 'Hora inválida'; end if;
  if jsonb_typeof(coalesce(p_params, '{}'::jsonb)) <> 'object' or length(coalesce(p_params, '{}'::jsonb)::text) > 2000 then raise exception 'Reglas inválidas'; end if;
  select to_jsonb(s) - 'updated_at' - 'updated_by' into v_before from public.notification_settings s where key = p_key;
  insert into public.notification_settings (key, enabled, send_time, params, updated_at, updated_by)
  values (p_key, p_enabled, p_send_time, coalesce(p_params, '{}'::jsonb), now(), auth.uid())
  on conflict (key) do update set enabled = excluded.enabled, send_time = excluded.send_time, params = excluded.params,
    updated_at = now(), updated_by = auth.uid();
  select to_jsonb(s) - 'updated_at' - 'updated_by' into v_after from public.notification_settings s where key = p_key;
  -- Solo si cambió algo.
  if v_before is distinct from v_after then
    insert into public.audit_log (actor_id, entity, entity_id, action, old_values, new_values)
    values (auth.uid(), 'notification_settings', p_key, 'notification_setting_changed', v_before, v_after);
  end if;
end $$;
revoke execute on function public.set_notification_setting(text, boolean, text, jsonb) from public, anon;
grant execute on function public.set_notification_setting(text, boolean, text, jsonb) to authenticated;

-- Igual que antes, pero sin registrar cuando lo único que cambia es last_sent_at.
create or replace function public.audit_row()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_action text := lower(tg_op);
begin
  -- Si un UPDATE no cambió nada (o solo marcas internas), no registramos ruido.
  if tg_op = 'UPDATE' and v_old - 'updated_at' - 'last_sent_at' = v_new - 'updated_at' - 'last_sent_at' then
    return new;
  end if;

  -- Acciones con nombre propio para que la auditoría se lea fácil.
  if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
    if old.status is distinct from new.status then
      v_action := case new.status
        when 'active'   then case when old.status = 'inactive' then 'member_reactivated' else 'member_approved' end
        when 'rejected' then 'member_rejected'
        when 'inactive' then 'member_deactivated'
        else 'member_status_changed' end;
    elsif old.role is distinct from new.role then
      v_action := 'role_changed';
    end if;
  end if;

  insert into public.audit_log (actor_id, entity, entity_id, action, old_values, new_values, reason)
  values (
    auth.uid(),
    tg_table_name,
    coalesce(v_new->>'id', v_old->>'id'),
    v_action,
    v_old,
    v_new,
    nullif(current_setting('app.audit_reason', true), '')
  );
  return coalesce(new, old);
end;
$$;

commit;

-- Fin de la migración 0024.
