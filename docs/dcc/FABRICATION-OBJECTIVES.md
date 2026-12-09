# Fabrication objectives — first operational slice

Status: branch implementation; no live client/operator account linkage, dispatch, payments, or production writes.

## Product goal
A request becomes one scoped, paid (or explicitly exempted), documented physical outcome. Each participant sees the current objective, responsible role, concrete next action and completion evidence. Job and Run remain separate; MBOs summarize outcomes rather than duplicate state.

## Views
- Staff: /backoffice/objectives uses the existing readJobs adapter and current staff gate, read-only. Stage labels are advisory; unmapped states are shown as unresolved. No counts if reads fail. Recorded blockers are staff-only. Suggested role is not a named assignment.
- Client: reusable role DTO and card for the exact authorized customer. Show agreed scope, material, quantity, requested date, quote items, payment state and next action. Never send internal notes, vendor rates, raw CRM rows, or margin. Requested date is not a promise.
- Operator: reusable DTO and card filtered by exact job and assigned person. Show run number, file revision, material, color, quantity, estimated time, status, QC and next action. No client contact details, quote, margin, unrelated assignments, or raw notes.
- Staff preview uses fictional data only. The real /portal routes stay unlinked until verified identity and record authorization exist. No anonymous preview of a real order.

## MBO scorecard — proposed pilot targets, not achieved metrics

| Objective | Key result | Evidence | Accountable role |
|---|---|---|---|
| Deliver a real first prototype | One approved scoped request delivered and reviewed | Quote revision, verified payment/exception, completed run, QC and receipt | DCC coordination |
| Activate resilient supply | Three verified FDM operators and two resin operators; one specialist backup | Current equipment, commercial permission, rates, availability and test evidence | Operations |
| Make jobs predictable | Every active job has a named owner, next action and due/next-review date | Canonical job record; no inferred assignments | Operations |
| Reduce coordination overhead | Repeat-job founder coordination at or below 30 minutes median after at least five comparable jobs | Actual time logs; denominator and exclusions visible | Operations |
| Protect quality and trust | Every delivered run has documented QC and artist review; every public release has explicit consent | Run QC record, delivery evidence, permission record | Quality reviewer |
| Validate economics | Every paid job reconciles client revenue, materials, operator fee, reprints and founder time | Accounting reference, actual cost/time records | Finance |

## Definition of ready and done
- Have a file: verify revision, rights, scale, intended use, material, quantity, printability and approval.
- Need guidance: paid/approved modeling scope separate from manufacture; preserve source revision; validate model and obtain client approval.
- Route: operator competency, owner permission, current machine condition, schedule, rate, material availability and refusal rights. Confirm one primary and backup. Do not treat a contact as capacity.
- Authorize: agreed scope and payment policy; payment/exception verified under the existing transition rules. Acceptance is not money received.
- Produce: one record per run, actual start/end, material, failure/reprint history and QC. Do not overwrite failed attempts.
- Deliver: receipt, comparison against acceptance criteria, client feedback, actual costs and operator payout.
- Document privately by default. Separate opt-ins for client identity, source imagery and public portfolio.

## Next sprint: activation, not another app
1. Reconcile the existing DCC CRM base and the Fabrication OS schema's intended base. Inspect actual fields, identities and links before any migration or write. No second queue.
2. Link a Clerk identity to one verified Person with an audited admin flow; never infer ownership from a name, email search result, route code, or client-supplied person id. Authorize every request server-side.
3. Implement repositories for jobs/runs/quote lines and a read-only role portal; test cross-account access, no-cache behavior, held/cancelled jobs, and private file access.
4. Introduce explicit run acceptance, assignment, versioned file handoff, state transitions, evidence and optimistic concurrency. Payment and payouts remain separate, with existing accounting controls.
5. Enable one scoped pilot with real client confirmation, operator acceptance, verified file and machine, and approval before manufacture; collect data for the targets above.
6. Run existing typecheck, lint, Jest, build, mobile and authorization tests before release. Do not mark the operating scoreboard Built solely from this UI.

No client data, contact details, actual project files, or payment records are added to this public repository.

## Equipment-owner and specialist handoff (activation requirements)
A person may own equipment, supervise access, perform modeling, operate a machine, or finish an object. Do not collapse these into one role or infer permission to run from availability. Store time-window source and confirmation separately from reservation, maintenance and production authorization.
- Equipment owner: machine identity, condition, maintenance request and responsibility, access terms, reservation window, agreed equipment fee; no unrelated job access.
- Model specialist: consented source reference, exact dimension/tolerance, orientation and attachment envelope, approved geometry revision, editable file and printable export, review and fixed fee/revision limit.
- Operator: approved run packet and assigned machine, file revision, scale, material/finish, exposure calibration, acceptance criteria, target window, operator-specific compensation and reporting. Show identity only with explicit permitted scope. No customer contact details or full client quote by default.
- Maintenance gate: distinguish vat release film, LCD protector and LCD panel; match manufacturer model; log part replacement, owner approval, leak inspection and calibration proof. Available capacity is not ready capacity. No production instruction until authorization and safety gates pass.
- Quote builder: separate modeling, equipment/operator, job materials, bounded retry allowance, coordination and QA; keep shared maintenance inventory outside direct job costs except agreed allocation. Record deposit and actual verified payments separately, reconcile founder labor and contribution. No supplier commitment from provisional rates.
- Privacy: use existing verified Clerk-to-Person mapping and scoped assignment; deny unknown actors, revoke access on reassignment, private file download authorization. Do not deploy real job identifiers, customer assets or prices to a public preview. The staff preview remains fictional until server-side linkage and deployment checks pass.
- Definition of first success: approved digital revision, one authorized measured form proof, optional finish coupons, QC and client review; no wearable-safety claim or case-study release inferred. Maintain independent gates for funding, documentation consent and delivery.
