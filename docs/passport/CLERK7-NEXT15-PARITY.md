# Clerk 7 / Next 15 parity contract

Locked on `lane/passport-clerk7-next15` after fast-forward to Clerk 4 `main` `1e5880eb594664a7210662c15eb6a48541dcd448`. Package versions at lock time: `@clerk/nextjs` 4.29.3, Next.js 14.2.25, React 18, TypeScript target `es2017`.

This note is the boundary for the isolated upgrade. It does not authorize a production promote, DNS change, hosted SQL migration, Airtable/Life OS write, leftover PR merge, or Clerk dashboard SSO change.

Live production stays on `dpl_AT2NcF6fQ4isKTG81mSpDMLJwsLy` (`www.dcc.miami` / `dcc.miami`). Rollback remains `dpl_692eW4tohtzANn4sBb6Pd4EAxKck`. `autoAssignCustomDomains` stays `false`.

## Must survive the upgrade

- Canonical production `*.vercel.app` hosts 308 to `https://www.dcc.miami` through `mutableRedirect`. The response headers stay mutable so Clerk does not throw `TypeError: immutable` / `MIDDLEWARE_INVOCATION_FAILED`.
- Unsigned non-public routes redirect to `/sign-in` with `redirect_url`, also through `mutableRedirect` (307).
- `/reports` and `/reports/*` responses keep `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, and `X-Robots-Tag: noindex`.
- `/edgezones` stays public so the withdrawn partnership page can 404 instead of bouncing to sign-in.
- Public catalog reads and `GET /api/organizations/by-id/artists` stay on explicit allowlists. Phone, email, notes, bookings, tokens, and staff-only fields stay off those payloads.
- Public survey preview stays read-only. `/api/surveys` and survey response submit stay non-public. An invitation token is not an auth substitute. Unsigned non-staff survey and org form submit return 401.
- Tenant authorization stays in `org_id` + `org_memberships` + `requireOrganizationStaff`. Clerk Organizations are not the tenant boundary.
- `npm run type-check` stays a ratchet against new file+code keys. The inherited ceiling after this sync is 13 keys. Do not widen it for Airtable/legacy CRM or brittle tests.
- Out of CI, and still expected to fail until a later CRM pass: `dcc-crm-graph-route-security` (`private, no-store` vs exact `no-store`) and `lib/airtable/crm-graph-transform.test.ts`.

## Later, not this upgrade

- Google SSO onboarding in the Clerk dashboard.
- GitHub tracking: [#99](https://github.com/moisestech/infra24/issues/99) Passport deploy-path, [#75](https://github.com/moisestech/infra24/issues/75) Passport MVP, [#47](https://github.com/moisestech/infra24/issues/47) verified enrollment.
- Deferred outside this lane: `#88` hosted SQL/archive, `dminti.infra24.com` DNS, Life OS/Airtable PATs, leftover PRs `#96`, `#94`, `#90`, `#55`, `#13`.
