# DCC Miami hostname tenancy

Phase 1 maps `{slug}.dcc.miami` to one organization slug. It does not change GoDaddy DNS, attach `*.dcc.miami`, or treat host routing as authorization.

## Request routing

- `dcc.miami` and `www.dcc.miami` stay on the DCC marketing site.
- `{slug}.dcc.miami/` rewrites to `/o/{slug}`. Other page paths rewrite to `/o/{slug}/...`.
- `/sign-in`, `/sign-up`, `/api/*`, `/__clerk/*`, and `/_next/*` stay on their real routes.
- Reserved labels (`www`, `mail`, `email`, `clerk`, `accounts`, `api`, `admin`, `cdn`, `assets`, and the rest of `RESERVED_DCC_SUBDOMAINS`) return HTTP 404.
- Unknown or inactive organization slugs return HTTP 404 from `app/o/[slug]/layout.tsx`.
- A request on `{slug}.dcc.miami` cannot load `/o/other` or `/api/organizations/by-slug/other`.
- Staff access still requires a Clerk session plus `org_memberships` and `requireOrganizationStaff`.

## App URL

`vercel.json` sets `NEXT_PUBLIC_APP_URL` to `https://www.dcc.miami`. Host-aware pages still prefer `x-forwarded-host` / `host` when present.

## Clerk multi-host readiness

Code now allowlists these production origins in `authorizedParties` and `allowedRedirectOrigins`:

- `https://www.dcc.miami`
- `https://dcc.miami`
- `https://dminti.dcc.miami`

Preview deployments also allow the current `VERCEL_URL`. Sign-in stays on the request host through the existing `/sign-in?redirect_url=` redirect. Satellite SSO is not enabled.

Dashboard settings still required before a public `dminti.dcc.miami` pilot, without changing cookie Domain to `.dcc.miami`:

1. Add `https://dminti.dcc.miami` as an allowed production origin / redirect URL on the existing Clerk application.
2. Keep the production Frontend API on the current DCC root. Do not turn on satellite mode for this first pilot.
3. Leave session cookies host-scoped. A session on `www.dcc.miami` should not automatically become a session on `dminti.dcc.miami`.
4. Keep unsigned protected routes on the mutable 307 `/sign-in` redirect. Do not weaken that path for tenant hosts.

Do not add wildcard Clerk DNS or change GoDaddy until Phase 0 zone inventory and Phase 2 ACME delegation are separately approved.
