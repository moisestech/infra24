# PA06 open PR convergence plan

No PR was opened, closed, merged, or pushed. Seven open PRs remain. Drafts still count toward the five-slot cap.

| PR | SHA | State | Plan |
| --- | --- | --- | --- |
| #127 | `68b279dfad191750806971a7bd3727b414fe8344` | MERGEABLE, BEHIND, CI success | Rebase onto current `main` after founder approval, then accept. Do not mix with Passport. |
| #55 | `245b539378f071c8d551523b713a627297d74860` | CONFLICTING | Preserve share/history work. Rebase after Passport. Remaining files: Atlas URL state, shareable views, tests. |
| #13 | `7a4c28fd0e3ba42f0f1f7b34effaa89c3d4b542e` | CONFLICTING | Preserve branch SHA. Retirement candidate after founder approval. |
| #88 | `05735b367590c88a37af6136fa291c9a87d76663` | draft, MERGEABLE | Keep as archive Postgres acceptance evidence. |
| #90 | `477c936dedeaf6c4538194851d325a03d0ea5faf` | draft, BEHIND, old CI fail | Preserve SHA. Resume later. |
| #94 | `62d985d6968ac18c45a7f76a3160ef14e05bccd2` | draft, BEHIND, old CI fail | Preserve SHA. Resume later. |
| #96 | `a8621ac10506cdf7f2e30931ce556d5922841c9c` | draft, BEHIND, old CI fail | Preserve SHA. Resume later. |

Path from seven to five, after approval only: retire or convert #13 and one of #90/#94/#96. Passport work stays on the current local branch until a checkpoint commit is approved.
