-- =============================================================================
-- MAMANÍ CLUB · Migración 0025 · Saldar entre dos (transferencias compensadas)
--
-- Si dos integrantes se deben entre sí en distintas juntadas, se compensa y se paga el
-- neto con UNA transferencia. Al marcarla, todas las deudas entre las dos (en las dos
-- direcciones y en cada juntada) quedan pagadas.
--  · settle_pair: "Pagado" del neto. Lo marcan cualquiera de las dos o una admin.
--  · confirm_pair_offset: neto $0 ("Se compensaron"). Recién cuando las DOS marcan
--    "Listo" se saldan las deudas. Si las cuentas cambian, se vuelve a confirmar.
-- Solo entre dos personas: no se compensan cadenas de tres o más.
-- =============================================================================
begin;

/** Deudas pendientes entre dos integrantes (las dos direcciones), en una moneda. */
create or replace function public.pair_items(p_a uuid, p_b uuid, p_currency text)
returns table (juntada_id uuid, from_member uuid, to_member uuid, amount_cents bigint)
language sql stable security definer set search_path = '' as $$
  select t.juntada_id, t.from_member, t.to_member, t.amount_cents::bigint
  from public.v_pending_transfers t
  where t.currency = p_currency
    and ((t.from_member = p_a and t.to_member = p_b) or (t.from_member = p_b and t.to_member = p_a))
  order by t.juntada_id, t.from_member;
$$;
revoke execute on function public.pair_items(uuid, uuid, text) from public, anon, authenticated;

/** Huella de las deudas entre dos (si cambia una, cambia la huella). */
create or replace function public.pair_key(p_a uuid, p_b uuid, p_currency text)
returns text language sql stable security definer set search_path = '' as $$
  select md5(coalesce(string_agg(i.juntada_id || ':' || i.from_member || ':' || i.to_member || ':' || i.amount_cents, ','
    order by i.juntada_id, i.from_member), ''))
  from public.pair_items(p_a, p_b, p_currency) i;
$$;
revoke execute on function public.pair_key(uuid, uuid, text) from public, anon;
-- Cualquier integrante ya puede leer las transferencias pendientes: la huella no expone nada nuevo.
grant execute on function public.pair_key(uuid, uuid, text) to authenticated;

/** Verifica que la pantalla muestre exactamente las deudas pendientes de hoy. */
create or replace function public.assert_pair_items(p_a uuid, p_b uuid, p_currency text, p_key text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.pair_items(p_a, p_b, p_currency)) then
    raise exception 'Ya no tienen deudas pendientes entre ustedes. Actualizá la pantalla.';
  end if;
  if public.pair_key(p_a, p_b, p_currency) <> p_key then
    raise exception 'Las cuentas cambiaron (se cargó o pagó algo). Actualizá la pantalla y volvé a intentar.';
  end if;
end $$;
revoke execute on function public.assert_pair_items(uuid, uuid, text, text) from public, anon, authenticated;

/** Salda en cada juntada todas las deudas entre las dos. */
create or replace function public.settle_pair_items(p_a uuid, p_b uuid, p_currency text, p_alias text)
returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select * from public.pair_items(p_a, p_b, p_currency) loop
    perform public.settle_transfer(r.juntada_id, r.from_member, r.to_member, r.amount_cents, p_alias);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.settle_pair_items(uuid, uuid, text, text) from public, anon, authenticated;

-- "Pagado" del neto: cualquiera de las dos o una admin. Todo o nada.
create or replace function public.settle_pair(p_a uuid, p_b uuid, p_currency text, p_key text, p_alias text default null)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_a = p_b then raise exception 'Tienen que ser dos integrantes distintas'; end if;
  if not (public.is_admin() or (public.is_active_member() and auth.uid() in (p_a, p_b))) then
    raise exception 'Solo las dos involucradas o una admin pueden marcar este pago' using errcode = '42501';
  end if;
  -- Orden fijo de bloqueo: dos "Pagado" a la vez no se pisan.
  perform pg_advisory_xact_lock(hashtext(least(p_a, p_b)::text || greatest(p_a, p_b)::text));
  perform public.assert_pair_items(p_a, p_b, p_currency, p_key);
  n := public.settle_pair_items(p_a, p_b, p_currency, p_alias);
  delete from public.pair_offsets where member_a = least(p_a, p_b) and member_b = greatest(p_a, p_b) and currency = p_currency;
  return n;
end $$;

-- Neto $0: cada una marca "Listo"; con las dos, se saldan.
create table if not exists public.pair_offsets (
  member_a      uuid not null references public.profiles(id),
  member_b      uuid not null references public.profiles(id),
  currency      text not null,
  items_key     text not null,
  confirmed_by  uuid[] not null default '{}',
  updated_at    timestamptz not null default now(),
  primary key (member_a, member_b, currency),
  check (member_a < member_b)
);
alter table public.pair_offsets enable row level security;
revoke all on public.pair_offsets from anon, authenticated;
grant select on public.pair_offsets to authenticated;
create policy "ven sus compensaciones" on public.pair_offsets for select to authenticated
  using (public.is_admin() or auth.uid() in (member_a, member_b));

create or replace function public.confirm_pair_offset(p_other uuid, p_currency text, p_key text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_a uuid := least(auth.uid(), p_other); v_b uuid := greatest(auth.uid(), p_other); v public.pair_offsets; v_net bigint;
begin
  if not public.is_active_member() or p_other = auth.uid() then raise exception 'No podés confirmar esta compensación' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(v_a::text || v_b::text));
  perform public.assert_pair_items(v_a, v_b, p_currency, p_key);
  select coalesce(sum(case when i.from_member = v_a then i.amount_cents else -i.amount_cents end), 0) into v_net
  from public.pair_items(v_a, v_b, p_currency) i;
  if v_net <> 0 then raise exception 'Ya no se compensan en cero. Actualizá la pantalla.'; end if;

  select * into v from public.pair_offsets where member_a = v_a and member_b = v_b and currency = p_currency for update;
  if not found or v.items_key <> p_key then
    -- Primera confirmación (o cambiaron las cuentas): arranca de nuevo.
    insert into public.pair_offsets (member_a, member_b, currency, items_key, confirmed_by, updated_at)
    values (v_a, v_b, p_currency, p_key, array[auth.uid()], now())
    on conflict (member_a, member_b, currency) do update set items_key = excluded.items_key, confirmed_by = excluded.confirmed_by, updated_at = now();
    return 'waiting';
  end if;
  if auth.uid() = any(v.confirmed_by) then return 'waiting'; end if;
  -- Confirmaron las dos: se saldan todas las deudas del desglose.
  perform public.settle_pair_items(v_a, v_b, p_currency, null);
  delete from public.pair_offsets where member_a = v_a and member_b = v_b and currency = p_currency;
  return 'done';
end $$;

revoke execute on function public.settle_pair(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.settle_pair(uuid, uuid, text, text, text) to authenticated;
revoke execute on function public.confirm_pair_offset(uuid, text, text) from public, anon;
grant execute on function public.confirm_pair_offset(uuid, text, text) to authenticated;

commit;

-- Fin de la migración 0025.
