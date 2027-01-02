-- Local invariant: active institutional membership cannot belong to an unverified identity.
-- Read-only. Local rehearsal databases only. Do not run against hosted Supabase.

select
  b.id as binding_id,
  b.clerk_instance,
  b.clerk_user_id,
  b.state as binding_state,
  b.verified_at,
  m.tenant,
  m.state as membership_state,
  b.created_at as binding_created_at,
  m.created_at as membership_created_at
from public.dcc_platform_member_bindings b
join public.dcc_institutional_memberships m
  on m.binding_id = b.id
where m.state = 'active'
  and (
    b.state = 'pending_verification'
    or b.verified_at is null
  )
order by b.clerk_user_id, m.tenant;
