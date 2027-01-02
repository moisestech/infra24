# PA12 proposed production Clerk fallback changes

Status: **proposal only**. Production Clerk settings were not changed.

Local sign-in and sign-up now sanitize `redirect_url` and apply tenant defaults in application code. Production Clerk Dashboard fallbacks can still override or fill gaps if they remain global.

## Current local application behavior

- Same-origin relative paths only
- External, protocol-relative, encoded, malformed, and loop redirects are rejected
- Valid protected destinations such as `/passport/me` are preserved
- DCC defaults: new member `/passport`, returning member `/passport/home`, logo `/`, sign-out `/passport`
- Smart Sign default remains `/dashboard` when the request is not a Passport flow
- Invalid tenant and host/query conflict fail closed to `/`
- Redirects never skip Passport or Smart Sign authorization

## Proposed production Clerk Dashboard changes

Do not apply these until a founder separately approves production Clerk changes.

1. Keep the production instance on the production Clerk application. Do not copy development `pk_test` settings.
2. Set the production Home URL to `https://www.dcc.miami/` so the Clerk logo does not send members to a Smart Sign dashboard.
3. Set the production after-sign-out URL to `https://www.dcc.miami/passport` only if the production app is the DCC Passport surface. If Smart Sign and DCC share one Clerk instance, leave the Dashboard after-sign-out URL unset and keep the application `afterSignOutUrl` tenant-specific.
4. Replace a global after-sign-in fallback of `/dashboard` with no Dashboard fallback, and let the application sanitizer choose:
   - DCC returning member `/passport/home`
   - DCC new member `/passport`
   - Smart Sign `/dashboard`
5. Replace a global after-sign-up fallback of `/dashboard` the same way. DCC sign-up should land on `/passport`.
6. Keep allowed redirect origins limited to the existing authorized parties. Do not add wildcard preview hosts for Passport.
7. Do not add a Dashboard redirect that skips `/passport/me` authorization or that treats tenant query branding as membership.

## Out of scope

Hosted Clerk Dashboard edits, production deploy, invitation, and DNS remain unauthorized.
