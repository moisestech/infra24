# INFRA24-PA10M cross-system acceptance matrix

Date: 2026-12-26  
Reuse: PA09, PA10, candidate `a26b9ac8`, branch head `20ccfef2`, PKG commit `e42e740`  
This matrix preserves PA10M evidence. Diagnostic authorization reproductions are not security acceptance. No hosted writes, Clerk configuration changes, account creation, invitations, issues, merges, deployments, or spending.

PA09S artifacts were not present in this worktree.

## Connector status

| System | PA10M result |
| --- | --- |
| Clerk MCP | `whoami` still requires authentication. Live dashboard config was not re-read. |
| Supabase Cursor MCP | Only `mcp_auth` is exposed. Catalog evidence is the ChatGPT inspection plus REST recheck. |
| PostHog MCP | Event-definition reads work. Query tools are unavailable. |
| GitHub | Branch head matches origin. No PR action. |

## Clerk and environment separation

| Check | Evidence | Result |
| --- | --- | --- |
| Local key class | `.env.local` publishable key prefix is `pk_test` | Development |
| Sign-in surface | `http://localhost:3035/sign-in?redirect_url=%2Fpassport%2Fme` rendered Google, email, Development mode | Verified |
| Authorized parties | `lib/auth/clerk-authorized-parties.ts` always includes `www.dcc.miami`, `dcc.miami`, `dminti.dcc.miami`; localhost parties only when `NODE_ENV !== 'production'` | Code-verified |
| Production instance | `docs/security/ops-05-identity-cutover.md` records that DCC Miami — Passport has no production instance | Documented, not re-read live |
| Email verification | Passport treats primary email `verification.status === 'verified'` | Code-verified |
| Domain cutover | Production domains remain a later Clerk/DNS decision | Unauthorized |

## Identity, membership, persistence

| Requirement | Evidence | Result |
| --- | --- | --- |
| One Person binding | Unique `(clerk_instance, clerk_user_id)` | Contract present locally; hosted bind RPC absent |
| DCC open enrollment | PA09 enroll inserts active `dcc` membership | Local verified |
| Lab deny-by-default | Lab enroll raises `enrollment_not_allowed` | Local verified |
| Query tenant cannot create membership | `?tenant=lab` directory path binds then requires membership | Local verified |
| Duplicate enrollment | Repeated owner GET keeps one `dcc/active` row | Local verified |
| Cross-tenant access | DCC member cannot read lab directory or `Lab Visible` | Local verified |
| Unverified email | Owner GET 409 `verify_account_first`; binding `pending_verification`; DCC membership row is still inserted | Gap recorded |
| Inactive membership | Withdrawn DCC membership denies directory 403; owner GET still 200 | Gap recorded |
| Publication withdrawal | Hosted withdraw sets `withdrawal_requested`; PA06 wrap returns draft to private and grant `withdrawn` | Local verified |
| Hosted persistence | Packet RPCs and membership tables absent; runtime refuses hosted DB URL | Unapplied |
| Server vs client save | Owner save returns `persistence: 'server'` only after durable write; UI says local draft when server storage is unavailable | Code-verified |

## Proposed hosted migrations versus hosted baseline

| File | Hosted need | Compatibility |
| --- | --- | --- |
| `20261126021500_dcc_owner_passport_revision_cas.sql` | Save/request RPCs absent; not in migration history | Depends on existing binding and draft columns |
| `20261226180000_dcc_passport_pa06_durable_profile.sql` | PA06 columns, three tables, PA06 RPCs absent | Additive; wraps live withdraw RPC |
| `20261226190000_dcc_passport_pa09_tenant_enrollment.sql` | Bind RPC absent; enroll RPC absent | Must follow PA06 |

Do not replay recorded `202611*` files.

## PostHog events

Capture is client-side in `lib/dcc/passport/analytics.ts`. Server capture is refused. Default properties: `environment`, `release_version`, `device_category`, `tenant: 'dcc'`, `$lib: 'dcc-passport-local'`. `distinct_id` is the Clerk user id when passed, otherwise a local `anon:` id. Blocked property names include email, bio, and feedback text.

| Event | Definition | Emission | Server-confirmed? |
| --- | --- | --- | --- |
| `passport_onboarding_started` | present | welcome start | No |
| `passport_onboarding_step_completed` | present | identity, then interests after save attempt | Interests records `persistence` `server` or `draft` |
| `passport_onboarding_completed` | present | only if `saved.persisted` | Yes, after save |
| `passport_help_mode_selected` | present | only if `saved.persisted` | Yes, after save |
| `passport_tour_started` | present | client | No |
| `passport_tour_completed` | present | only if `saved.persisted` | Yes, after save |
| `passport_tour_skipped` | absent | coded, not observed | Not fabricated |
| `passport_tooltip_opened` | absent | coded, not observed | Not fabricated |
| `passport_profile_saved` | present, last seen `2026-12-26T23:06:28.478691Z` | only if `saved.persisted` | Yes, after save |
| `passport_resource_opened` | present | client | No |
| `passport_feedback_submitted` | present | signed-in only after successful POST | Yes, after server receipt |
| `passport_introduction_requested` | absent | declared, not emitted | Not fabricated |

The nine observed events are the present definitions above. Queryability remains blocked. Localhost is excluded by the project `$host` test filter and is not member activation. Fallback `release_version` is `pa05-local-20261226` when no Vercel commit SHA is present.

## Missing evidence

- Hosted backup restore path: CLI listed no backups and PITR disabled
- Remaining DCC table and function ACLs
- Live Clerk development and production dashboard config
- Independent authenticated restore
- PostHog `query:read`
- Hosted apply, staging cutover, production deploy

## Existing issues and PKG

- Issue [#73](https://github.com/moisestech/infra24/issues/73) remains the seven-legacy-table RLS gate. Advisor findings were reconciled to that issue and to `docs/security/ops-03-release-packets.md`. No new issue was created.
- PKG notes at local commit `e42e740` already record one Person binding, tenant selection does not grant membership, and identity confirmation is not enrollment. No duplicate Foam notes were written. PKG was not pushed.

## Cursor handoff

1. Founder signs in locally. Cursor then re-runs onboarding, save, sign-out, fresh-session restore, privacy, and `?tenant=lab` denial.
2. Optional ChatGPT SELECT-only ACL queries from the PA09 packet.
3. Founder confirms a restore path. Hosted SQL stays unauthorized until a separate approval.
4. Do not treat catalog inspection as migration readiness.

## Minimum founder decisions

1. Complete local Clerk sign-in
2. Optional ACL dump
3. Restore-path confirmation
4. Separate hosted SQL authorization
5. PostHog `query:read`
6. Whether to commit the local PA10 docs and tests
