# Local release candidate checks

Recorded for `local/dminti-ops-consolidation`. This note does not authorize a push, a pull request, or a hosted change.

## Vercel Git settings

Project `infra24` (`prj_Je0osI8457wL0Srp9ti74DUeAnVO`) on team `moises-sanabrias-projects` is connected to GitHub `moisestech/infra24`. The production branch is `main`. `gitProviderOptions.createDeployments` is `enabled`. The project has no ignored build step. Preview and production both carry the live environment, with no branch restriction. No project setting or environment variable was changed.

`vercel.json` on this branch now skips the Vercel build when `VERCEL_GIT_COMMIT_REF` is `local/dminti-ops-consolidation` and lets every other branch, including `main`, continue. The ignore command can see preview variables while it runs. The Next.js build does not run for this branch.

## Pull-request CI

`.github/workflows/ci.yml` now builds with the same placeholder Clerk and Supabase values as `build:career`. The optional Memory Agent step no longer receives the hosted service-role key. `.github/workflows/deploy.yml` still deploys with `--prod` only on a push to `main`.

## Build and TypeScript

`3d-force-graph@1.79.0` was missing from the installed modules even though the lockfile already pinned it. Installing that locked package let `npm run build` finish with placeholder credentials.

`tsc --noEmit` on `origin/main` (`6ea68a3`), without that package installed, reported 210 errors, including `PeopleNetworkField.tsx`, `ArtworkForceField.tsx`, and `CommunityField.tsx`. The same check on this branch, after the package was installed, reported 178 errors. None are in `lib/ops` or `components/ops`. The branch does not add those three component errors. Two generated `.next/types` errors appear only after a local build and are not source errors to repair here.

Frozen checksums were read again and not modified:

- RC-A1 `24be04a967899a760b9156aaf740e44c97b53e66d522458616a4e8446cb8f30f`
- RC-A2 `32965d1c4a543c9b410654a2679819e063425696f827cb9dc7166ef0f0377a48`

## Two coordinator browsers

Two Clerk development users signed in through separate browser contexts to `http://localhost:3000/o/dminti/operations`. The database was loopback PostgreSQL `dcc_ops_schema_test` on `127.0.0.1:55434`. Coordinator A proposed an assignment. Coordinator B saw that saved row and changed its end time. Coordinator A's stale revision was rejected.

```json
{"url":"http://localhost:3000/o/dminti/operations","sharedEdit":true,"staleRejected":true}
```

The development user ids are not production accounts. The passwords and Clerk keys stay outside git.
