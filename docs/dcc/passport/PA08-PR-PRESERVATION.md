# Significant PR preservation rule

Date: 2026-12-26  
Status: founder-approved operating rule. Local documentation only.

No significant PR may close unmerged without a verified preservation and disposition record covering implementation, commit provenance, migrations, architectural decisions, tests, unresolved requirements, and the reason for closure.

The existing five-open-PR maximum, including drafts, remains approved.

This file does not close, merge, rebase, or open pull requests.

## Required disposition fields

- PR number and purpose
- Original head and base SHA
- Reason for retirement
- Recoverable archival reference
- Useful implementation disposition
- Migration provenance
- Test preservation
- Unresolved requirements
- Successor issue or implementation
- Restoration instructions
- Founder approval where required

## Retrospective: PR #72

- Purpose: RFC to reconcile Join, signup, login, Passport and profile into one member/node lifecycle.
- Head: `a718e07e01737cf01a3783c4c8a00d78b1dd31c4` on `spec/unified-website-membership-node-rfc-20261122`
- Base: `main` `6ea68a31d0a57b66319fcc2b22a29482c064aaf1`
- Closed unmerged: 2026-12-15T18:10:23Z
- Reason: 295 commits behind current release shape and conflicting with `main`. Membership lifecycle stays on #75, #79 and #80. The branch should not land as-is.
- Archival reference: `refs/archive/pr-72-a718e07e`
- Useful implementation: membership SQL, owner CAS, publication grants, steward review, identity-review and approved-snapshot migrations. See `docs/dcc/passport/PA08-RECOVERY-MATRIX.md`.
- Migration provenance: `20261124130727`, `20261124130801`, `20261124130802`, `20261124130804`, `20261125205617`, `20261126021500`, plus later #72-only `20261126110000` and `20261126140000`.
- Tests: original focused Passport, publication, tenant and booking checks succeeded on the PR head. Current candidate preserves recovered contracts in local Passport tests.
- Unresolved: identity review, approved snapshots, live People reconcile, hosted apply.
- Successor: PA06/PA07 local recovery; issues #75 #79 #80 #100.
- Restoration: `git switch --detach refs/archive/pr-72-a718e07e` or `git bundle unbundle .data/pa08-pr-72-87.bundle`.
- Founder approval: preservation and recovery of useful implementation approved for PA08. Hosted apply and invitations remain unauthorized.

## Retrospective: PR #87

- Purpose: independent private Passport pilot extraction.
- Head: `a916cbbeefcae2598884273874fa6cc0a3805cdc` on `release/dcc-passport-private-pilot`
- Base: `main` `6ea68a31d0a57b66319fcc2b22a29482c064aaf1`
- Closed unmerged: 2026-12-15T18:10:20Z
- Reason: extraction conflicts with `main` and was already marked do not merge. Passport stays off `main` until one branch is cut from current `main`, after Clerk development instance and hosted backup are in place. Release criteria remain on #75.
- Archival reference: `refs/archive/pr-87-a916cbbe`
- Useful implementation: private owner Passport APIs, enrollment, recovered `202611*` SQL through owner CAS. Later identity-review and snapshot migrations from #72 were not on this extraction.
- Migration provenance: `20261124130727` through `20261126021500`.
- Tests: focused owner and database checks succeeded; full `test` and Vercel failed on the PR head.
- Unresolved: hosted apply, production Clerk/backup gates, current-main rebase.
- Successor: PA06/PA07 local recovery; issue #75.
- Restoration: `git switch --detach refs/archive/pr-87-a916cbbe` or the same local bundle.
- Founder approval: same PA08 preservation approval. No merge of the historical extraction.

## Seven currently open PRs

Prepared disposition only. SHAs rechecked 2026-12-26. No PR action taken.

| PR | Purpose | Head SHA | Proposed disposition |
| --- | --- | --- | --- |
| #127 | Bakehouse Smart Sign radio and later question types | `68b279dfad191750806971a7bd3727b414fe8344` | Keep. Rebase after founder approval. Separate from Passport. |
| #55 | Shareable Atlas, Passport entry and artwork edition views | `245b539378f071c8d551523b713a627297d74860` | Preserve. Conflicting. Rebase after Passport. |
| #13 | Cloudinary-backed 3D School curriculum asset layer | `7a4c28fd0e3ba42f0f1f7b34effaa89c3d4b542e` | Preserve SHA. Retirement candidate after founder approval and a preservation record. |
| #88 | Isolated PostgreSQL archive acceptance | `05735b367590c88a37af6136fa291c9a87d76663` | Keep as archive evidence. Base is not `main`. |
| #90 | Fabricate managed quote pilot | `477c936dedeaf6c4538194851d325a03d0ea5faf` | Preserve SHA. Resume later. |
| #94 | Digital art curriculum preview | `62d985d6968ac18c45a7f76a3160ef14e05bccd2` | Preserve SHA. Resume later. |
| #96 | Fabrication OS objectives and role views | `a8621ac10506cdf7f2e30931ce556d5922841c9c` | Preserve SHA. Resume later. |

Path from seven to five, after approval only: retire or convert #13 and one of #90/#94/#96, each with a preservation record.

## Bundle

Local recovery bundle: `.data/pa08-pr-72-87.bundle`  
`git bundle verify` succeeded. The bundle contains both archival heads and complete history. It is gitignored and was not uploaded.
