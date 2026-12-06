begin;

-- Memberships cascade from the group; media and its visibility are untouched.
create or replace function public.delete_salon_portfolio_group(p_group uuid)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not coalesce(public.is_admin(),false) then
    raise exception 'Samo administratori mogu brisati grupe.' using errcode='42501';
  end if;
  delete from public.salon_comparison_groups where id=p_group;
  if not found then raise exception 'Grupa više nije dostupna.'; end if;
  return p_group;
end
$$;

revoke all on function public.delete_salon_portfolio_group(uuid) from public,anon,authenticated;
grant execute on function public.delete_salon_portfolio_group(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
