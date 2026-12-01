-- Pruebas de la migración 0021 (quién marca que una invitada pagó).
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
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;
create function pg_temp.id(k text) returns uuid language sql as $$ select v from ids where k = $1 $$;
create function pg_temp.net(j uuid, m text) returns bigint language sql as
  $$ select coalesce((select net_cents from public.v_juntada_member_balances where juntada_id = j and member_id = pg_temp.id(m)), 0) $$;

create function pg_temp.status(j uuid) returns text language sql as
  $$ select settlement_status from public.v_juntada_status where juntada_id = j $$;

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@x.com','{"first_name":"Ana","last_name":"A","username":"ana"}'),
 ('00000000-0000-0000-0000-00000000000b','b@x.com','{"first_name":"Bea","last_name":"B","username":"bea"}'),
 ('00000000-0000-0000-0000-00000000000c','c@x.com','{"first_name":"Caro","last_name":"C","username":"caro"}');
update public.profiles set status = 'active';
insert into ids values ('a','00000000-0000-0000-0000-00000000000a'), ('b','00000000-0000-0000-0000-00000000000b'), ('c','00000000-0000-0000-0000-00000000000c');
insert into ids select 'casa', id from public.categories where code = 'j_casa';
insert into ids select 'comida', id from public.categories where code = 'comida';
insert into ids select 'asados', id from public.categories where name = 'Asados';

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000d','d@x.com','{"first_name":"Dani","last_name":"D","username":"dani"}');
update public.profiles set status = 'active';
insert into ids values ('d','00000000-0000-0000-0000-00000000000d');

-- Ana paga entre Ana, Bea y "Lu" (invitada de Bea): Lu le debe a Ana.
select pg_temp.as_user(pg_temp.id('a'));
insert into ids select 'j', public.create_juntada('Asado', '2026-11-07', pg_temp.id('casa'));
insert into ids select 'g', public.create_expense(pg_temp.id('j'), 'Asados', pg_temp.id('comida'), 9000000, pg_temp.id('a'),
  array[pg_temp.id('a'), pg_temp.id('b')], p_subcategory_id => pg_temp.id('asados'),
  p_guests => jsonb_build_array(jsonb_build_object('name', 'Lu', 'responsible_id', pg_temp.id('b'))));
insert into ids select 'lu', id from public.expense_shares where expense_id = pg_temp.id('g') and guest_name = 'Lu';

-- Quien cobra (Ana) puede marcarlo.
select public.set_guest_paid(pg_temp.id('lu'), true);
select pg_temp.check((select guest_paid_at is not null from public.expense_shares where id = pg_temp.id('lu')), 'quien cobra marca Pagado');
-- La responsable (Bea) puede desmarcarlo.
select pg_temp.as_user(pg_temp.id('b'));
select public.set_guest_paid(pg_temp.id('lu'), false);
select pg_temp.check((select guest_paid_at is null from public.expense_shares where id = pg_temp.id('lu')), 'la responsable también');
-- Otra integrante (Dani) no.
select pg_temp.as_user(pg_temp.id('d'));
select pg_temp.expect_error($q$ select public.set_guest_paid(pg_temp.id('lu'), true) $q$, 'otra integrante no puede');
