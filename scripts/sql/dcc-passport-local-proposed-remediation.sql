-- Proposed local remediation for PA10 diagnostic leftovers.
-- DO NOT RUN unless a founder explicitly approves local remediation.
-- Never run against hosted project gpprdwgyllgintrxekzg.
-- Do not DELETE bindings, drafts, or membership rows.
-- Keep the Person bindings as diagnostic evidence.

-- Preview only:
-- select b.clerk_user_id, b.state, m.tenant, m.state
--   from public.dcc_platform_member_bindings b
--   join public.dcc_institutional_memberships m on m.binding_id = b.id
--  where b.clerk_user_id in (
--    'pa09_1798342089133_unverified',
--    'pa09_1798342098015_unverified'
--  );

begin;

update public.dcc_institutional_memberships m
   set state = 'withdrawn',
       updated_at = now()
  from public.dcc_platform_member_bindings b
 where m.binding_id = b.id
   and b.clerk_instance = 'local-dev-instance'
   and b.clerk_user_id in (
     'pa09_1798342089133_unverified',
     'pa09_1798342098015_unverified'
   )
   and b.state = 'pending_verification'
   and b.verified_at is null
   and m.tenant = 'dcc'
   and m.state = 'active';

-- Bindings remain pending_verification. Membership rows remain, now withdrawn.
-- rollback;  -- default until approved
-- commit;    -- only after explicit local approval
rollback;
