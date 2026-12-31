begin;
create or replace function public.gateway_mark_nuki_command_accepted(command_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.hardware_commands c
  set result_code = 'ble_accepted', result_detail = 'Nuki accepted the command'
  where c.id = command_id and c.device = 'nuki' and c.status = 'running'
    and c.lease_until > now() and exists (
      select 1 from public.hardware_gateways g
      where g.id = c.gateway_id and g.auth_user_id = auth.uid() and g.enabled
    );
  if not found then raise exception 'Command cannot be acknowledged'; end if;
end;
$$;
revoke execute on function public.gateway_mark_nuki_command_accepted(uuid) from public, anon;
grant execute on function public.gateway_mark_nuki_command_accepted(uuid) to authenticated;
commit;