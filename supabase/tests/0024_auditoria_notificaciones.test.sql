-- Pruebas de la migración 0024 (auditoría de notificaciones).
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

-- Bea (moderadora) cambia la hora, una frase y una categoría: todo queda auditado con su nombre.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.set_notification_setting('deudora', true, '11:30', '{}'::jsonb);
select public.set_notification_setting('deudora', true, '11:30', '{}'::jsonb); -- sin cambios: no registra
select public.set_notification_setting('deudora', false, '11:30', '{}'::jsonb);
insert into public.notification_messages (kind, title, body) values ('weekly', 'Hola', 'Che');
update public.notification_messages set title = 'Hola reinas' where title = 'Hola';
insert into public.categories (kind, name, sort_order) values ('gasto', 'Hielo', 99);
select pg_temp.as_user(null);

select pg_temp.check((select count(*) from public.audit_log where entity = 'notification_settings' and actor_id = '00000000-0000-0000-0000-00000000000b') = 2, 'cambios de ajustes auditados (sin duplicar los que no cambian)');
select pg_temp.check((select (old_values->>'enabled')::boolean and not (new_values->>'enabled')::boolean from public.audit_log
  where entity = 'notification_settings' order by occurred_at desc, id desc limit 1), 'guarda antes y después');
select pg_temp.check((select count(*) from public.audit_log where entity = 'notification_messages' and actor_id = '00000000-0000-0000-0000-00000000000b') = 2, 'frases auditadas');
select pg_temp.check(exists (select 1 from public.audit_log where entity = 'categories' and actor_id = '00000000-0000-0000-0000-00000000000b'), 'categorías auditadas');
-- El sistema anota la última frase usada: no ensucia la auditoría.
create temp table antes as select count(*) as n from public.audit_log;
update public.notification_messages set last_sent_at = now() where title = 'Hola reinas';
select pg_temp.check((select count(*) from public.audit_log) = (select n from antes), 'last_sent_at no se audita');

-- Solo las admins leen la auditoría.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.audit_log) = 0, 'la moderadora no ve la auditoría');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.audit_log) > 0, 'la admin sí');
