-- Pruebas de la migración 0025 (saldar entre dos).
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
create function pg_temp.k() returns text language sql as $$ select public.pair_key(pg_temp.id('a'), pg_temp.id('b'), 'ARS') $$;
create function pg_temp.pend(f text, t text) returns bigint language sql as
  $$ select coalesce(sum(amount_cents), 0) from public.v_pending_transfers where from_member = pg_temp.id(f) and to_member = pg_temp.id(t) $$;

-- Juntada 1: Ana le debe a Bea 5.000 · Juntada 2: Ana le debe 20.000 · Juntada 3: Bea le debe a Ana 10.000.
select pg_temp.as_user(pg_temp.id('a'));
insert into ids select 'j1', public.create_juntada('J1', '2026-11-01', pg_temp.id('casa'));
select public.create_expense(pg_temp.id('j1'), 'Asados', pg_temp.id('comida'), 1000000, pg_temp.id('b'), array[pg_temp.id('a'), pg_temp.id('b')], p_subcategory_id => pg_temp.id('asados'));
insert into ids select 'j2', public.create_juntada('J2', '2026-11-02', pg_temp.id('casa'));
select public.create_expense(pg_temp.id('j2'), 'Asados', pg_temp.id('comida'), 4000000, pg_temp.id('b'), array[pg_temp.id('a'), pg_temp.id('b')], p_subcategory_id => pg_temp.id('asados'));
insert into ids select 'j3', public.create_juntada('J3', '2026-11-03', pg_temp.id('casa'));
select public.create_expense(pg_temp.id('j3'), 'Asados', pg_temp.id('comida'), 2000000, pg_temp.id('a'), array[pg_temp.id('a'), pg_temp.id('b')], p_subcategory_id => pg_temp.id('asados'));
-- Otra deuda que no es del par: Caro le debe a Bea.
insert into ids select 'j4', public.create_juntada('J4', '2026-11-04', pg_temp.id('casa'));
select public.create_expense(pg_temp.id('j4'), 'Asados', pg_temp.id('comida'), 400000, pg_temp.id('b'), array[pg_temp.id('c'), pg_temp.id('b')], p_subcategory_id => pg_temp.id('asados'));

select pg_temp.check(pg_temp.pend('a','b') = 2500000 and pg_temp.pend('b','a') = 1000000, 'sin compensar: Ana debe 25.000 y Bea 10.000');

-- Dani (no está en el par) no puede marcarlo.
select pg_temp.as_user(pg_temp.id('d'));
select pg_temp.expect_error($q$ select public.settle_pair(pg_temp.id('a'), pg_temp.id('b'), 'ARS', pg_temp.k()) $q$, 'una tercera no puede saldar el par');
-- Con una huella vieja (cuentas cambiaron) se rechaza.
select pg_temp.as_user(pg_temp.id('a'));
select pg_temp.expect_error($q$ select public.settle_pair(pg_temp.id('a'), pg_temp.id('b'), 'ARS', 'vieja') $q$, 'si cambiaron las cuentas, pide actualizar');
-- Ana marca Pagado el neto: quedan saldadas las tres juntadas, en las dos direcciones.
select pg_temp.check(public.settle_pair(pg_temp.id('a'), pg_temp.id('b'), 'ARS', pg_temp.k()) = 3, 'salda las 3 deudas del desglose');
select pg_temp.check(pg_temp.pend('a','b') = 0 and pg_temp.pend('b','a') = 0, 'no quedan deudas entre las dos');
select pg_temp.check(pg_temp.pend('c','b') = 200000, 'la deuda de Caro no se toca (solo entre dos)');

-- Neto cero: Ana y Bea se deben 10.000 cada una. Hace falta que confirmen las dos.
insert into ids select 'j5', public.create_juntada('J5', '2026-11-05', pg_temp.id('casa'));
select public.create_expense(pg_temp.id('j5'), 'Asados', pg_temp.id('comida'), 2000000, pg_temp.id('b'), array[pg_temp.id('a'), pg_temp.id('b')], p_subcategory_id => pg_temp.id('asados'));
insert into ids select 'j6', public.create_juntada('J6', '2026-11-06', pg_temp.id('casa'));
select public.create_expense(pg_temp.id('j6'), 'Asados', pg_temp.id('comida'), 2000000, pg_temp.id('a'), array[pg_temp.id('a'), pg_temp.id('b')], p_subcategory_id => pg_temp.id('asados'));
select pg_temp.check(public.confirm_pair_offset(pg_temp.id('b'), 'ARS', pg_temp.k()) = 'waiting', 'Ana confirma: falta Bea');
select pg_temp.check(public.confirm_pair_offset(pg_temp.id('b'), 'ARS', pg_temp.k()) = 'waiting', 'confirmar dos veces no alcanza');
select pg_temp.check(pg_temp.pend('a','b') = 1000000, 'todavía no se saldó');
select pg_temp.as_user(pg_temp.id('b'));
select pg_temp.check(public.confirm_pair_offset(pg_temp.id('a'), 'ARS', pg_temp.k()) = 'done', 'Bea confirma: listo');
select pg_temp.check(pg_temp.pend('a','b') = 0 and pg_temp.pend('b','a') = 0, 'quedaron a mano en cada juntada');
select pg_temp.check(not exists (select 1 from public.pair_offsets), 'no queda la confirmación pendiente');
select pg_temp.expect_error($q$ select public.confirm_pair_offset(pg_temp.id('a'), 'ARS', pg_temp.k()) $q$, 'sin deudas no hay nada para confirmar');
