-- Pruebas de la migración 0022 (recordatorios para confirmar).
\set ON_ERROR_STOP on
create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FALLA  %', label; end if; raise notice 'OK  %', label; end $$;

select pg_temp.check((select count(*) from public.notification_messages where kind = 'rsvp_reminder') = 17, 'las 17 frases cargadas');
select pg_temp.check((select bool_and(length(title) <= 80) from public.notification_messages where kind = 'rsvp_reminder'), 'todas entran en el título');
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@x.com','{"first_name":"Ana","last_name":"A","username":"ana"}');
insert into public.notification_log (kind, member_id, ref_id, step, sent_on, title, body)
values ('rsvp_reminder', '00000000-0000-0000-0000-00000000000a', gen_random_uuid(), 1, current_date, 't', 'b');
select pg_temp.check(true, 'se puede registrar un recordatorio');
