-- Pruebas de la migración 0026 (permiso de Enviar ahora).
\set ON_ERROR_STOP on
create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
  execute case when uid is null then 'reset role' else 'set role authenticated' end;
end $$;
create or replace function pg_temp.expect_error(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'OK  %  (rechazado: %)', label, sqlerrm; return; end;
  raise exception 'FALLA  % — debía ser rechazado', label;
end $$;
create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FALLA  %', label; end if; raise notice 'OK  %', label; end $$;

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@x.com','{"first_name":"Ana","last_name":"A","username":"ana"}'),
 ('00000000-0000-0000-0000-00000000000b','b@x.com','{"first_name":"Bea","last_name":"B","username":"bea"}'),
 ('00000000-0000-0000-0000-00000000000c','c@x.com','{"first_name":"Caro","last_name":"C","username":"caro"}');
update public.profiles set status = 'active';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_set_member_role('00000000-0000-0000-0000-00000000000b', 'moderator');

-- Sin permiso, la moderadora no puede enviar.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check(not public.can_broadcast(), 'moderadora sin permiso no envía');
select pg_temp.expect_error($q$ select public.log_broadcast('t', 'b', 1, 1) $q$, 'no puede registrar un envío');
select pg_temp.expect_error($q$ select public.admin_set_moderator_permission('00000000-0000-0000-0000-00000000000b', true) $q$, 'no puede darse el permiso sola');
select pg_temp.expect_error($q$ insert into public.moderator_permissions (member_id, can_broadcast) values ('00000000-0000-0000-0000-00000000000b', true) $q$, 'ni escribiendo la tabla');

-- La admin le da el permiso: queda auditado.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($q$ select public.admin_set_moderator_permission('00000000-0000-0000-0000-00000000000c', true) $q$, 'solo a moderadoras');
select public.admin_set_moderator_permission('00000000-0000-0000-0000-00000000000b', true);
select pg_temp.check(exists (select 1 from public.audit_log where action = 'moderator_permission_changed'), 'dar el permiso queda en la auditoría');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check(public.can_broadcast(), 'con permiso, envía');
select public.log_broadcast('Hola', 'Che', 3, 3);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check(exists (select 1 from public.audit_log where action = 'notification_broadcast' and actor_id = '00000000-0000-0000-0000-00000000000b'), 'el envío queda en la auditoría');
-- Si deja de ser moderadora, pierde el permiso.
select public.admin_set_member_role('00000000-0000-0000-0000-00000000000b', 'member');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check(not public.can_broadcast(), 'al dejar de ser moderadora lo pierde');
