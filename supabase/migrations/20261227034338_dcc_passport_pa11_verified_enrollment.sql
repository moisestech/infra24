-- PA11 verified enrollment. Additive correction after the unexecuted PA09 packet.
-- Do not apply to hosted project gpprdwgyllgintrxekzg without founder approval.
-- Unverified identity may bind as pending_verification, but cannot acquire
-- active institutional membership. Withdrawn membership is not reactivated.

create or replace function public.dcc_enroll_verified_clerk_member(
  p_instance text,
  p_subject text,
  p_email_verified boolean,
  p_tenant text default 'dcc'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_binding uuid;
  v_membership_state text;
begin
  if p_tenant is null or p_tenant not in ('dcc', 'lab') then
    raise exception 'invalid_enrollment' using errcode = '22023';
  end if;

  v_binding := public.dcc_bind_verified_clerk_member(p_instance, p_subject, p_email_verified);

  -- Verification is required before any institutional membership write.
  if p_email_verified is not true then
    return v_binding;
  end if;

  if p_tenant = 'dcc' then
    select state into v_membership_state
      from public.dcc_institutional_memberships
     where binding_id = v_binding and tenant = 'dcc'
     for update;

    if v_membership_state is null then
      insert into public.dcc_institutional_memberships (binding_id, tenant, state)
      values (v_binding, 'dcc', 'active')
      on conflict (binding_id, tenant) do nothing;
      return v_binding;
    end if;

    if v_membership_state = 'active' then
      update public.dcc_institutional_memberships
         set updated_at = now()
       where binding_id = v_binding and tenant = 'dcc' and state = 'active';
    end if;

    -- withdrawn or suspended memberships stay unchanged
    return v_binding;
  end if;

  if exists (
    select 1 from public.dcc_institutional_memberships
     where binding_id = v_binding and tenant = p_tenant and state = 'active'
  ) then
    return v_binding;
  end if;

  raise exception 'enrollment_not_allowed' using errcode = '42501';
end
$$;

revoke all on function public.dcc_enroll_verified_clerk_member(text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.dcc_enroll_verified_clerk_member(text, text, boolean, text) to service_role;

comment on function public.dcc_enroll_verified_clerk_member(text, text, boolean, text) is
  'Verified DCC open enrollment only. Unverified identity cannot acquire membership. Withdrawn membership is not reactivated. Lab enrollment is denied unless an active membership already exists.';
