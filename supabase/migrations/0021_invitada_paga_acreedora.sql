-- =============================================================================
-- MAMANÍ CLUB · Migración 0021 · Quién marca que una invitada pagó
--
-- Cada transferencia de una invitada (su parte de un gasto) se marca como Pagado por
-- separado. Ahora también puede marcarla quien cobra (quien pagó ese gasto), además de
-- la responsable de la invitada y las admins.
-- =============================================================================
begin;

create or replace function public.set_guest_paid(p_share_id uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.expense_shares; v_before jsonb; v_juntada uuid; v_creditor uuid;
begin
  select * into v from public.expense_shares where id = p_share_id for update;
  if not found or v.guest_name is null then raise exception 'Esa parte no es de una invitada'; end if;
  select e.juntada_id, e.paid_by into v_juntada, v_creditor from public.expenses e join public.juntadas j on j.id = e.juntada_id
  where e.id = v.expense_id and e.status = 'active' and j.status = 'active';
  if v_juntada is null then raise exception 'El gasto no existe o está anulado'; end if;
  if not (public.is_admin() or (public.is_active_member() and auth.uid() in (v.member_id, v_creditor))) then
    raise exception 'Solo quien cobra, la responsable de la invitada o una admin puede marcar su pago' using errcode = '42501';
  end if;
  v_before := public.expense_snapshot(v.expense_id);
  update public.expense_shares
     set guest_paid_at = case when p_paid then now() end,
         guest_paid_by = case when p_paid then auth.uid() end
   where id = p_share_id;
  perform public.write_audit('expenses', v.expense_id, case when p_paid then 'guest_paid' else 'guest_unpaid' end,
    v_before, public.expense_snapshot(v.expense_id));
end $$;
revoke execute on function public.set_guest_paid(uuid, boolean) from public, anon;
grant execute on function public.set_guest_paid(uuid, boolean) to authenticated;

commit;

-- Fin de la migración 0021.
