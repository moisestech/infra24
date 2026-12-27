# PA07 open PR convergence plan

Refreshed 2026-12-26. No PR was opened, closed, merged, or pushed. Seven open PRs remain. Drafts still count toward the five-slot cap.

| PR | SHA | Draft | Mergeable | Merge state | CI | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| #127 | `68b279dfad191750806971a7bd3727b414fe8344` | no | MERGEABLE | BEHIND | CI success, Vercel success | Rebase onto current `main` after founder approval, then accept. Keep separate from Passport. |
| #55 | `245b539378f071c8d551523b713a627297d74860` | no | CONFLICTING | DIRTY | Vercel success; no current `test` check | Preserve shareable Atlas/Passport URL work. Rebase after Passport. |
| #13 | `7a4c28fd0e3ba42f0f1f7b34effaa89c3d4b542e` | no | CONFLICTING | DIRTY | Vercel comments only | Preserve branch SHA. Retirement candidate after founder approval. |
| #88 | `05735b367590c88a37af6136fa291c9a87d76663` | yes | MERGEABLE | CLEAN | archive-postgres success | Keep as archive Postgres acceptance evidence. Base is not `main`. |
| #90 | `477c936dedeaf6c4538194851d325a03d0ea5faf` | yes | MERGEABLE | BEHIND | CI failure 2026-11-28 | Preserve SHA. Resume later. |
| #94 | `62d985d6968ac18c45a7f76a3160ef14e05bccd2` | yes | MERGEABLE | BEHIND | CI failure 2026-12-08 | Preserve SHA. Resume later. |
| #96 | `a8621ac10506cdf7f2e30931ce556d5922841c9c` | yes | MERGEABLE | BEHIND | CI failure 2026-12-09 | Preserve SHA. Resume later. |

SHAs are unchanged from the PA06 packet. Path from seven to five, after approval only: retire or convert #13 and one of #90/#94/#96.

Passport remains on local branch `feat/dcc-passport-early-access-20261226`. Checkpoint `1dd6499e` is local and unpushed. PA07 acceptance changes remain an uncommitted candidate diff.

Issue ownership from the PA05 handoff stays unchanged: #75 #99 #73 #70 #68 #47 #80 #42 #79 #43 #69 #100 #45 #39 #41 #48 #50 #49 #40 #89 #97 #38.
