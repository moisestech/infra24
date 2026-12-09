# OPS-05 production identity cutover

Recorded for `local/dminti-ops-consolidation`. This note does not create a Clerk production instance, invite accounts, grant memberships, import a private register, change DNS, rotate keys, or merge pull request 95.

## Recommendation

Use one production Clerk instance of the existing application DCC Miami — Passport (`app_3MenuxDLZoklkzJVDBORWofSYy8`). Do not create a second Clerk application for DMINTI. Do not use sculpted-discipline.

Vercel production currently uses that application's development instance (`ins_3MenuvFKz3nUf70fszX3FPUgYgV`). The connected Clerk workspace has development instances for DCC Miami — Passport and sculpted-discipline. Neither application has a production instance.

Tenant access stays in Supabase `org_memberships`. One person can hold different roles on different organizations. A DMINTI coordinator membership must not be `super_admin` and should not be `org_admin`.

## Why the operations role is `coordinator`

Operations checks the membership for the requested organization in `lib/ops/access-core.mjs` and `lib/ops/local-store.mjs`. Control-plane mutations do the same in `lib/control-plane/auth.ts` (`assertOrgRole` filters `org_id`).

Legacy membership lookup does not. `ClerkServerService.getUserMembership` in `lib/clerk-server.ts` loads `.eq('clerk_user_id', userId).single()` with no organization filter. An `org_admin` row then receives announcement, artist, claim, analytics, and member permissions. `types/user.ts` also gives `org_admin` user and organization management. Navigation shows the admin UI for that role.

`coordinator` is already a coordinator inside the operations module. It is absent from those legacy permission lists and from `CONTROL_MUTATE_ROLES`. After real production user ids exist, both coordinators should be active `coordinator` rows on the DMINTI organization only (`cec44261-f42f-492e-8d03-388a5213069c`, slug `dminti`).

## Cutover, when separately approved

1. Create the production instance of DCC Miami — Passport. Confirm the current Clerk plan price first. This is one production instance on the existing application, not a subscription per institution.
2. Keep `dcc.miami` and `www.dcc.miami` as the primary site (`lib/marketing/site-url.ts`). Add `dminti.infra24.com` as a satellite on the same Clerk instance. Sign-in remains `/sign-in` and returns to the requested path (`middleware.ts`). The institutional page uses Clerk, not a Vercel developer login.
3. Point the Clerk webhook (`app/api/webhooks/clerk/route.ts`) at the production instance before relying on it. Do not rotate `CLERK_WEBHOOK_SECRET` until that cutover is approved.
4. Replace production `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` with the production instance keys. Leave preview on the current keys until a preview decision is made.
5. Invite the two named coordinators in the production instance. Do not create them in the development instance. Do not reuse synthetic operations users. Copy each verified `user_…` id, then run the idempotent membership statement that lives outside git: `role = coordinator`, `is_active = true`, DMINTI organization only. Revocation sets `is_active = false`.
6. Rollback is restoring the previous production Clerk environment values. Do not delete the development instance.

Development `user_…` ids will not exist in the new production instance. Supabase rows keyed by those ids will not match until those people sign in again or are reconciled. The two coordinators have no Clerk accounts in the matching development instance, so they have nothing to migrate.

## Hosted operations adapter

`lib/ops/local-store.mjs` uses `pg`, TLS for the hosted hosts, and a URL guard that allows the hosted database only when `VERCEL_ENV` is production. Preview is refused. Request values are passed as query parameters. Every institutional read and write includes `org_id`. Assignment updates include the expected revision. The handler checks membership before a write.

The pool still uses the Supabase postgres role, which bypasses row security. A later approval can add an `ops_app` role with no superuser rights, grants only on `institutional_*`, and `SELECT` on `organizations` and `org_memberships`. This pass does not change `OPS_DATABASE_URL` or that role.

Frozen containment files were not edited. SHA-256 remains `24be04a967899a760b9156aaf740e44c97b53e66d522458616a4e8446cb8f30f` and `32965d1c4a543c9b410654a2679819e063425696f827cb9dc7166ef0f0377a48`. Local prove after the parameter change returned a persisted assignment, a rejected stale revision, a published shift, a limited fellow, a denied cross-tenant write, and an idempotent import.

## Broader tests

Pull request 95 stays green on `__tests__/lib/ops-schedule.test.ts`, `__tests__/lib/ops-access.test.ts`, and `__tests__/lib/public-routes.test.ts`. That is not a full regression pass. Those three files were not narrowed further in this pass.

A credential-free `npx jest --runInBand` on this worktree reported 21 failed suites, 55 failed tests, and 85 passed suites. None of the failed suites are under `lib/ops`, `components/ops`, or `app/o`. The failures are inherited: missing browser or runtime APIs (`IntersectionObserver`, `TransformStream`, `Request`, pointer capture), unrelated assertions in workshops, bookings, and network layout, and `__tests__/setup.ts` containing no tests.

## Private import

The register stays outside git and is not fetched. `docs/security/ops-import-template.md` is the local file shape. A missing or inactive identity stays unresolved and is not written. December and January are separate source keys or specific dates. Holiday ranges are exceptions. Availability, scheduled assignments, and completed hours stay separate. Several people may work in different rooms at the same time. The real file is imported only after coordinator ids exist and a separate confirmation.

## Deployment, not run here

1. Production Clerk instance approved and created on the Passport application.
2. Domains and webhook updated.
3. Production Clerk keys swapped. Preview unchanged until decided.
4. Both coordinators invited, ids verified, `coordinator` memberships written.
5. Optional private import from the local file.
6. Merge pull request 95 only after a separate merge approval. That merge runs the production deploy.
7. Open `https://dminti.infra24.com/o/dminti/operations` in a normal browser, sign in with Clerk, and confirm the footer stamp. DNS and `dminti-ops.vercel.app` stay unchanged unless that host does not already route here. A missing route is a separate DNS approval.

## Smallest next approval

Authorize creating the production instance of DCC Miami — Passport and listing `dcc.miami` and `dminti.infra24.com` on it. That decision does not swap keys, send invitations, insert memberships, import the register, or merge.
