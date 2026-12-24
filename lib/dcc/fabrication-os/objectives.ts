import type { FabricationJob, FabricationRun, OperatingStage, QuoteLine } from './domain'
import { mapLegacyJobStage } from './legacy-map'
import { toClientJobView } from './redact'
import { can } from './permissions'
import type { DccJob } from '@/lib/dcc/jobs'

export type Objective = {
  title: string
  owner: 'DCC coordination' | 'Client' | 'Operator' | 'DCC quality review'
  nextAction: string
  evidence: string
}
const reconcile: Objective = {
  title: 'Reconcile job status',
  owner: 'DCC coordination',
  nextAction: 'Verify the operating stage and payment evidence independently.',
  evidence: 'A confirmed stage, with a separate payment reference when applicable.',
}
const objectives: Record<OperatingStage, Objective> = {
  'New Inquiry': { title: 'Understand the request', owner: 'DCC coordination', nextAction: 'Confirm intended use, quantity, dimensions and deadline.', evidence: 'A bounded written request.' },
  Scoped: { title: 'Make the request quotable', owner: 'DCC coordination', nextAction: 'Validate files, material choice, operator availability and cost.', evidence: 'Reviewed file, client requirements and supplier estimate.' },
  Quoted: { title: 'Agree on the scope', owner: 'Client', nextAction: 'Review the actual quote and confirm or request changes.', evidence: 'Recorded approval of the specific quote revision.' },
  Accepted: { title: 'Confirm production funding', owner: 'DCC coordination', nextAction: 'Reconcile agreed payment terms and the payment reference.', evidence: 'Verified payment authorization; acceptance alone is insufficient.' },
  'Payment Pending': { title: 'Confirm production funding', owner: 'Client', nextAction: 'Resolve the agreed payment requirement with DCC.', evidence: 'Verified payment or explicit permitted exception.' },
  'Production Authorized': { title: 'Prepare the production handoff', owner: 'DCC coordination', nextAction: 'Confirm the approved file, material, machine and operator.', evidence: 'Approved run packet and confirmed capacity.' },
  'Open for Fabrication': { title: 'Allocate verified capacity', owner: 'DCC coordination', nextAction: 'Obtain acceptance from an eligible operator and reserve equipment.', evidence: 'Named operator, authorized machine and time window.' },
  'Assigned / Claimed': { title: 'Prepare the assigned run', owner: 'Operator', nextAction: 'Review the run packet and verify the sliced file before starting.', evidence: 'Confirmed settings, material, equipment and schedule.' },
  'In Production': { title: 'Produce the agreed object', owner: 'Operator', nextAction: 'Record actual run progress, material use and exceptions.', evidence: 'Run log and physical output; failed runs recorded separately.' },
  'Review / QC': { title: 'Verify the physical result', owner: 'DCC quality review', nextAction: 'Inspect the output against agreed dimensions, finish and acceptance criteria.', evidence: 'Recorded QC result with measurements and photos where permitted.' },
  Ready: { title: 'Arrange handoff', owner: 'DCC coordination', nextAction: 'Confirm pickup or delivery arrangements.', evidence: 'Agreed handoff and contact confirmation.' },
  Delivered: { title: 'Close the feedback loop', owner: 'DCC coordination', nextAction: 'Confirm client receipt and reconcile actual time, cost and feedback.', evidence: 'Receipt, client response and private run documentation.' },
  Documented: { title: 'Return useful knowledge', owner: 'DCC coordination', nextAction: 'Reconcile the job and operator compensation; publish only with permission.', evidence: 'Reconciled costs and payout plus approved or private documentation.' },
  Closed: { title: 'Job closed', owner: 'DCC coordination', nextAction: 'Retain the authorized record; no further production action.', evidence: 'Closed job record.' },
  Declined: { title: 'Request declined', owner: 'DCC coordination', nextAction: 'Retain the decision; do not dispatch.', evidence: 'Recorded decline.' },
  Cancelled: { title: 'Request cancelled', owner: 'DCC coordination', nextAction: 'Confirm any outstanding obligations; do not dispatch.', evidence: 'Recorded cancellation and reconciliation as required.' },
  'On Hold': { title: 'Resolve the hold', owner: 'DCC coordination', nextAction: 'Confirm the hold reason and authorized resumption stage.', evidence: 'Recorded resolution before resuming.' },
}
export function objectiveForStage(stage: OperatingStage): Objective {
  return objectives[stage] ?? reconcile
}

// The legacy CRM has distinct labels; map only explicit, known values.
// No payment, file, QC, run or delivery claim is inferred from free text.
const legacyAliases: Record<string, OperatingStage> = {
  'Needs Info': 'New Inquiry',
  Scoping: 'Scoped',
  Production: 'In Production',
  'Closed / Lost': 'Declined',
}
export function staffJobObjective(job: Pick<DccJob, 'stage' | 'blocker'>) {
  const mapped = mapLegacyJobStage(job.stage)
  const stage = mapped ? mapped.operatingStage : legacyAliases[job.stage] ?? null
  const objective = stage ? objectiveForStage(stage) : reconcile
  return {
    ...objective,
    stage,
    recordedBlocker: job.blocker?.trim() || undefined,
    sourceStatus: job.stage,
    // This is an advisory read of the legacy row, not proof of a run or payment.
    evidenceVerified: false as const,
  }
}

export function clientObjectiveView(actorPersonId: string | undefined, job: FabricationJob, quoteLines: readonly QuoteLine[] = []) {
  if (!actorPersonId || !can('client', 'view_own_client_job', {
    actorPersonId, subjectPersonId: job.customerId,
  })) return null
  const objective = objectiveForStage(job.operatingStage)
  return {
    ...toClientJobView(job, quoteLines),
    objective: { title: objective.title, owner: objective.owner, nextAction: objective.nextAction },
    onHold: job.operatingStage === 'On Hold',
  }
}

const runActions: Record<FabricationRun['status'], string> = {
  Ready: 'Await assignment and approval.', Assigned: 'Review file revision and machine authorization.',
  Queued: 'Confirm material, settings and schedule.', Printing: 'Record actual progress and exceptions.',
  'Cooling / Curing': 'Complete the approved cooling or curing workflow.',
  'Post Processing': 'Finish the part to the agreed specification.', QC: 'Record inspection evidence and outcome.',
  Complete: 'Confirm output and handoff with DCC.', Paused: 'Report blocker; await authorized resumption.',
  Failed: 'Record failure and request a new authorized run.', Cancelled: 'Do not start or resume.',
  'Reprint Required': 'Request a new authorized run; do not overwrite the prior record.',
}

export function operatorObjectiveView(actorPersonId: string | undefined, job: FabricationJob, runs: readonly FabricationRun[]) {
  if (!actorPersonId) return []
  return runs.filter(run => run.jobId === job.id && run.operatorId === actorPersonId &&
    can('fabricator', 'update_assigned_run', { actorPersonId, subjectPersonId: run.operatorId }))
    .map(run => ({
      runId: run.id,
      runNumber: run.runNumber,
      jobCode: job.jobCode,
      // Expose technical fields only; scope/client notes may contain identifying details.
      status: run.status,
      fileVersion: run.fileVersion,
      material: run.material,
      color: run.color,
      quantity: run.quantity,
      estimatedMinutes: run.estimatedMinutes,
      qcState: run.qcState,
      nextAction: job.operatingStage === 'On Hold' || job.operatingStage === 'Cancelled' || job.operatingStage === 'Declined' || job.operatingStage === 'Closed'
        ? 'Do not start or resume production; contact DCC coordination.'
        : runActions[run.status],
    }))
}

export type ClientObjectiveView = NonNullable<ReturnType<typeof clientObjectiveView>>
export type OperatorObjectiveView = ReturnType<typeof operatorObjectiveView>[number]
