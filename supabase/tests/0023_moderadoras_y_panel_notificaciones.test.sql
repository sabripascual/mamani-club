-- Pruebas de la migración 0023 (moderadoras y panel de notificaciones).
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

-- La admin hace moderadora a Bea.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.admin_set_member_role('00000000-0000-0000-0000-00000000000b', 'moderator');
select pg_temp.check((select role::text from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 'moderator', 'la admin asigna moderadora');

-- Bea (moderadora) puede editar ajustes, frases y categorías.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check(public.can_moderate(), 'la moderadora modera');
select public.set_notification_setting('deudora', true, '11:30', '{}'::jsonb);
select pg_temp.check((select send_time from public.notification_settings where key = 'deudora') = '11:30', 'cambia la hora');
select pg_temp.expect_error($q$ select public.set_notification_setting('deudora', true, '11:15', '{}'::jsonb) $q$, 'solo horas en punto o y media');
insert into public.notification_messages (kind, title, body) values ('weekly', 'Hola', 'Che');
select pg_temp.check(exists (select 1 from public.notification_messages where title = 'Hola'), 'agrega frases');
insert into public.categories (kind, name, sort_order) values ('gasto', 'Hielo', 99);
select pg_temp.check(exists (select 1 from public.categories where name = 'Hielo'), 'crea categorías');
select pg_temp.expect_error($q$ select public.admin_set_member_role('00000000-0000-0000-0000-00000000000c', 'admin') $q$, 'no puede cambiar roles');
select pg_temp.expect_error($q$ select public.admin_set_member_status('00000000-0000-0000-0000-00000000000c', 'inactive') $q$, 'no puede desactivar integrantes');

-- Caro (integrante) no puede nada de eso.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check(not public.can_moderate(), 'una integrante no modera');
select pg_temp.expect_error($q$ select public.set_notification_setting('deudora', false, null, '{}'::jsonb) $q$, 'una integrante no cambia ajustes');
select pg_temp.check((select count(*) from public.notification_messages) = 0, 'una integrante no ve las frases');
select pg_temp.as_user(null);

select pg_temp.check((select count(*) from public.notification_messages where kind = 'debtor') = 5
  and (select count(*) from public.notification_messages where kind = 'creditor') = 3
  and (select count(*) from public.notification_messages where kind = 'guest_debt') = 1, 'frases de deudas e invitadas cargadas');
