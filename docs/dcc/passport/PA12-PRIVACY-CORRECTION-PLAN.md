# PA12 privacy correction plan

Status: **plan only**. Hosted PostHog was not changed. Session recording stays off.

## Current local analytics contract

Passport capture remains client-side in `lib/dcc/passport/analytics.ts`.

- Release attribution uses an exact Git SHA from Vercel or the verified local git process in `scripts/tools/dcc-verified-git-release.js`.
- Missing metadata is labeled `unknown`.
- A dirty worktree is marked `dirty` and is never reported as a clean commit.
- Development traffic stays non-activation (`activation: false`).
- Profile-save capture still runs only after confirmed server persistence.
- Browser-local feedback stays distinguishable as `persistence: browser-local`.
- Blocked properties still include email, bio, and feedback text.

## Proposed hosted PostHog corrections

Do not apply these until a founder separately approves hosted PostHog changes.

1. Keep session recording off.
2. Keep localhost `$host` traffic in the test-account filter so local rehearsal is not member activation.
3. Enable IP anonymization. Earlier review recorded `anonymize_ips` as false.
4. Review GeoIP properties, including city, postal code, and approximate coordinates, and disable them if they are not required.
5. Keep console-log and performance capture off unless a later review needs them.
6. Do not connect the member database to PostHog.
7. Keep development, preview, dirty-worktree, and `unknown` release events out of activation reporting.
8. Prefer the new SHA / dirty / `unknown` properties over historical sprint labels such as `pa05-local-20261226` and `pa11-local-20261227`.

## Out of scope

Hosted PostHog setting changes, production deploy, invitations, and public profiles remain unauthorized.
