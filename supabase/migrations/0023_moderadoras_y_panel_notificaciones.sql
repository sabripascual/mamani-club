-- =============================================================================
-- MAMANÍ CLUB · Migración 0023 · Moderadoras y panel de notificaciones
--
--  1. Rol "moderator" (Moderadora): administra notificaciones y categorías, nada más.
--  2. notification_settings: cada tipo de notificación con su interruptor, su hora y sus
--     reglas editables (las lee el reloj que corre cada 30 minutos).
--  3. notification_job_runs: qué tipos programados ya se mandaron cada día (para que el
--     reloj no los repita aunque corra varias veces).
--  4. Frases editables también para deudas (en orden) e invitadas (al azar).
--
-- Se corre entera en el SQL Editor (una sola transacción). El valor nuevo del enum no se
-- usa en esta misma transacción: las comparaciones van con ::text.
-- =============================================================================
begin;

-- -----------------------------------------------------------------------------
-- 1. ROL MODERADORA
-- -----------------------------------------------------------------------------
alter type public.member_role add value if not exists 'moderator';

/** Admin o moderadora activa. */
create or replace function public.can_moderate()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active' and role::text in ('admin', 'moderator')
  );
$$;
revoke execute on function public.can_moderate() from public, anon;
grant execute on function public.can_moderate() to authenticated;

-- Categorías: las administran admins y moderadoras.
drop policy if exists "admins crean categorías" on public.categories;
drop policy if exists "admins editan categorías" on public.categories;
create policy "moderan crean categorías" on public.categories
  for insert to authenticated with check (public.can_moderate());
create policy "moderan editan categorías" on public.categories
  for update to authenticated using (public.can_moderate()) with check (public.can_moderate());

create or replace function public.admin_delete_category(p_category_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.categories;
begin
  if not public.can_moderate() then raise exception 'Solo una admin o moderadora puede hacer esto' using errcode = '42501'; end if;
  select * into v from public.categories where id = p_category_id;
  if not found then raise exception 'La categoría no existe'; end if;
  if v.code is not null then
    raise exception 'Esta categoría la usan los rankings: se puede renombrar o archivar, pero no borrar';
  end if;
  if exists (select 1 from public.categories where parent_id = p_category_id) then
    raise exception 'Primero borrá o mové sus subcategorías';
  end if;
  if exists (select 1 from public.expenses where category_id = p_category_id or subcategory_id = p_category_id)
     or exists (select 1 from public.juntadas where type_id = p_category_id) then
    raise exception 'Ya se usó en juntadas o gastos: archivala para ocultarla sin perder el historial';
  end if;
  delete from public.categories where id = p_category_id;
end $$;

-- Frases: las administran admins y moderadoras.
drop policy if exists "admins leen mensajes" on public.notification_messages;
drop policy if exists "admins crean mensajes" on public.notification_messages;
drop policy if exists "admins editan mensajes" on public.notification_messages;
drop policy if exists "admins borran mensajes" on public.notification_messages;
create policy "moderan leen mensajes" on public.notification_messages for select to authenticated using (public.can_moderate());
create policy "moderan crean mensajes" on public.notification_messages for insert to authenticated with check (public.can_moderate());
create policy "moderan editan mensajes" on public.notification_messages for update to authenticated using (public.can_moderate()) with check (public.can_moderate());
create policy "moderan borran mensajes" on public.notification_messages for delete to authenticated using (public.can_moderate());

-- -----------------------------------------------------------------------------
-- 2. FRASES DE DEUDAS (EN ORDEN) E INVITADAS
-- -----------------------------------------------------------------------------
alter table public.notification_messages add column if not exists position int;
alter table public.notification_messages drop constraint notification_messages_kind_check;
alter table public.notification_messages add constraint notification_messages_kind_check
  check (kind in ('weekly', 'birthday', 'birthday_week', 'event_new', 'rsvp_reminder', 'debtor', 'creditor', 'guest_debt'));

-- Los textos que estaban fijos en la app. {juntada}, {monto}, {detalle}, {invitada}, {acreedora}.
insert into public.notification_messages (kind, position, title, body)
select v.kind, v.pos, v.title, v.body from (values
  ('debtor', 1, 'Perrita deudora!', 'No te olvides de transferir tu parte de la juntada: {juntada} ({monto})'),
  ('debtor', 2, 'Rata inmunda, animal rastrero…', 'Tu deuda te sigue esperando · {juntada} · {monto}'),
  ('debtor', 3, 'URA SECA PAGAAAAA!', 'Estás a un día de que mandemos el sicario… · {juntada} · {monto}'),
  ('debtor', 4, 'DEJÁ DE MOSTRAR LA HILACHA!', 'Hasta a mí me da vergüenza…… · {juntada} · {monto}'),
  ('debtor', 5, 'SI TODAVÍA NO TENÉS VERGÜENZA', 'Buscate un 8 hs!!!!! · {juntada} · {monto}'),
  ('creditor', 1, 'Viejitaaa! Todavía te deben', 'La plata no vuelve sola… · {detalle} · te deben {monto}'),
  ('creditor', 2, 'APURÁ ESAS RATONAS!', 'Tirá un mensajito al grupo… · {detalle} · te deben {monto}'),
  ('creditor', 3, 'NOSOTRAS TE AVISAMOS!', 'Si no les hacés acordar… ¡a llorar al campito! · {detalle} · te deben {monto}'),
  ('guest_debt', null, 'Tu invitada {invitada} sigue debiendo 🐀', 'Le debe {monto} a {acreedora} por {juntada}. Cuando pague, marcalo en la juntada.')
) as v(kind, pos, title, body)
where not exists (select 1 from public.notification_messages m where m.kind = v.kind);

-- -----------------------------------------------------------------------------
-- 3. AJUSTES DE CADA TIPO DE NOTIFICACIÓN
-- -----------------------------------------------------------------------------
create table if not exists public.notification_settings (
  key         text primary key check (key ~ '^[a-z_]{2,40}$'),
  enabled     boolean not null default true,
  send_time   text check (send_time is null or send_time ~ '^([01][0-9]|2[0-3]):(00|30)$'),
  params      jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles(id)
);

alter table public.notification_settings enable row level security;
revoke all on public.notification_settings from anon, authenticated;
grant select on public.notification_settings to authenticated;
create policy "moderan leen ajustes" on public.notification_settings for select to authenticated using (public.can_moderate());

/** Guarda los ajustes de un tipo (solo admins y moderadoras). */
create or replace function public.set_notification_setting(p_key text, p_enabled boolean, p_send_time text, p_params jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_moderate() then raise exception 'Solo una admin o moderadora puede hacer esto' using errcode = '42501'; end if;
  if p_send_time is not null and p_send_time !~ '^([01][0-9]|2[0-3]):(00|30)$' then raise exception 'Hora inválida'; end if;
  if jsonb_typeof(coalesce(p_params, '{}'::jsonb)) <> 'object' or length(coalesce(p_params, '{}'::jsonb)::text) > 2000 then raise exception 'Reglas inválidas'; end if;
  insert into public.notification_settings (key, enabled, send_time, params, updated_at, updated_by)
  values (p_key, p_enabled, p_send_time, coalesce(p_params, '{}'::jsonb), now(), auth.uid())
  on conflict (key) do update set enabled = excluded.enabled, send_time = excluded.send_time, params = excluded.params,
    updated_at = now(), updated_by = auth.uid();
end $$;
revoke execute on function public.set_notification_setting(text, boolean, text, jsonb) from public, anon;
grant execute on function public.set_notification_setting(text, boolean, text, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. CORRIDAS DEL RELOJ (un tipo programado, una vez por día)
-- -----------------------------------------------------------------------------
create table if not exists public.notification_job_runs (
  job     text not null,
  day     date not null,
  ran_at  timestamptz not null default now(),
  primary key (job, day)
);
alter table public.notification_job_runs enable row level security;
revoke all on public.notification_job_runs from anon, authenticated;
grant select on public.notification_job_runs to authenticated;
create policy "moderan ven las corridas del reloj" on public.notification_job_runs for select to authenticated using (public.can_moderate());

-- Las corridas y el historial también los ven las moderadoras.
drop policy if exists "admins ven las corridas" on public.cron_runs;
create policy "moderan ven las corridas" on public.cron_runs for select to authenticated using (public.can_moderate());

commit;

-- Fin de la migración 0023.
