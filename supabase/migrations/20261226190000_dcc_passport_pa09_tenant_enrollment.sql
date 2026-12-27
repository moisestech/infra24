-- PA09 tenant enrollment authorization.
-- Local rehearsal first. Do not apply to hosted project gpprdwgyllgintrxekzg
-- without founder approval. Person binding stays separate from institutional membership.
-- Query-parameter tenant selection must not create membership.

create or replace function public.dcc_bind_verified_clerk_member(
  p_instance text,
  p_subject text,
  p_email_verified boolean
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_binding uuid;
  v_state text;
begin
  if p_instance is null or length(p_instance) not between 3 and 160
     or p_subject is null or length(p_subject) not between 6 and 160 then
    raise exception 'invalid_enrollment' using errcode = '22023';
  end if;

  insert into public.dcc_platform_member_bindings (
    clerk_instance, clerk_user_id, state, verified_at
  ) values (
    p_instance, p_subject,
    case when p_email_verified is true then 'pending_reconciliation' else 'pending_verification' end,
    case when p_email_verified is true then now() else null end
  )
  on conflict (clerk_instance, clerk_user_id) do update
    set updated_at = now()
    where public.dcc_platform_member_bindings.state in ('pending_verification', 'pending_reconciliation')
  returning id, state into v_binding, v_state;

  if v_binding is null then
    select id, state into v_binding, v_state
      from public.dcc_platform_member_bindings
     where clerk_instance = p_instance and clerk_user_id = p_subject;
  end if;

  if v_binding is null then
    raise exception 'enrollment_failed' using errcode = '22023';
  end if;
  if v_state in ('withdrawn', 'suspended', 'deleted') then
    raise exception 'membership_restricted' using errcode = '42501';
  end if;

  if p_email_verified is true and v_state = 'pending_verification' then
    update public.dcc_platform_member_bindings
       set state = 'pending_reconciliation',
           verified_at = coalesce(verified_at, now()),
           updated_at = now()
     where id = v_binding and state = 'pending_verification';
  end if;

  return v_binding;
end
$$;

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
begin
  if p_tenant is null or p_tenant not in ('dcc', 'lab') then
    raise exception 'invalid_enrollment' using errcode = '22023';
  end if;

  v_binding := public.dcc_bind_verified_clerk_member(p_instance, p_subject, p_email_verified);

  -- DCC Passport entry is the configured open-enrollment path.
  -- Lab and any future tenant stay deny-by-default unless membership already exists.
  if p_tenant = 'dcc' then
    insert into public.dcc_institutional_memberships (binding_id, tenant, state)
    values (v_binding, 'dcc', 'active')
    on conflict (binding_id, tenant) do update
      set updated_at = now()
      where public.dcc_institutional_memberships.state = 'active';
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

revoke all on function public.dcc_bind_verified_clerk_member(text, text, boolean) from public, anon, authenticated;
revoke all on function public.dcc_enroll_verified_clerk_member(text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.dcc_bind_verified_clerk_member(text, text, boolean) to service_role;
grant execute on function public.dcc_enroll_verified_clerk_member(text, text, boolean, text) to service_role;

comment on function public.dcc_bind_verified_clerk_member(text, text, boolean) is
  'Create or return one Person binding. Does not grant institutional membership.';
comment on function public.dcc_enroll_verified_clerk_member(text, text, boolean, text) is
  'DCC open enrollment only. Lab enrollment is denied unless an active membership already exists.';
