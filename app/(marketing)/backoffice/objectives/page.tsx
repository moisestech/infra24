import type { Metadata } from 'next'
import Link from 'next/link'
import { ClipboardList } from 'lucide-react'
import { StaffPage } from '@/components/dcc/backoffice/StaffSection'
import { readJobs } from '@/lib/dcc/backoffice/crm-reads'
import { noticeFromRead } from '@/lib/dcc/backoffice/table-read'
import { hasScaleUpAccess } from '@/lib/dcc/scale-up-auth'
import { clientObjectiveView, operatorObjectiveView, staffJobObjective } from '@/lib/dcc/fabrication-os/objectives'
import { ClientObjectiveCard, OperatorObjectiveCard } from '@/components/dcc/portal/FabricationObjectiveViews'
import type { FabricationJob, FabricationRun } from '@/lib/dcc/fabrication-os/domain'

export const metadata: Metadata = { title: 'Fabrication objectives', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

// Synthetic example only. Never pass an actual CRM record to preview role cards.
const example: FabricationJob = {
  id: 'demo-job', jobCode: 'DEMO-001', jobName: 'Example object', projectTitle: 'Small sculptural prototype',
  customerId: 'demo-client', operatingStage: 'Assigned / Claimed', serviceIds: [], intendedMachineIds: [],
  scope: 'One form study; not a finished wearable product.', materialSummary: 'PLA', quantity: 1,
  paymentState: 'Paid', documentationPermission: false, portfolioPermission: false,
  fileReceived: true, technicalReview: true, materialConfirmation: true, prototypeScoping: true,
}
const demoRun: FabricationRun = {
  id: 'demo-run', jobId: example.id, runNumber: 1, operatorId: 'demo-operator',
  status: 'Assigned', fileVersion: 'demo-v01', material: 'PLA', color: 'Neon pink', quantity: 1, qcState: 'Pending',
}

export default async function ObjectivesPage() {
  // Check before reading records; layout alone is not an authorization boundary.
  if (!(await hasScaleUpAccess())) return null
  const read = await readJobs()
  const notice = noticeFromRead(read)
  const rows = read.status === 'records' ? read.records.map(job => ({ job, objective: staffJobObjective(job) })) : []
  const open = rows.filter(({ objective }) => !['Closed', 'Cancelled', 'Declined'].includes(objective.stage ?? ''))
  const unknown = open.filter(({ objective }) => objective.stage === null).length
  const blocked = open.filter(({ objective }) => Boolean(objective.recordedBlocker) || objective.stage === 'On Hold').length
  const client = clientObjectiveView('demo-client', example)
  const operator = operatorObjectiveView('demo-operator', example, [demoRun])[0]

  return (
    <StaffPage title="Fabrication objectives" lede="One accountable next action for every request. These live legacy job records are advisory, not verified production or payment events." icon={ClipboardList} token="cyan" notices={notice ? [notice] : []}>
      {read.status === 'records' ? <>
        <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-4">
          {[['Open / unresolved', open.length], ['Recorded blockers', blocked], ['Stage unresolved', unknown]].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-[var(--cdc-border)] p-3"><p className="text-xs text-neutral-500">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p></div>
          ))}
        </div>
        <h2 className="mt-8 text-xl font-semibold">Next actions</h2>
        <p className="mt-1 text-sm text-neutral-500">Owner is the recommended responsible role, not a confirmed assignment. Evidence is required, not yet certified.</p>
        {open.length === 0 ? <p className="mt-4 text-sm">No open or unresolved jobs in this read.</p> : null}
        <ul className="mt-4 space-y-3">
          {open.map(({ job, objective }) => (
            <li key={job.id} className="rounded-2xl border border-[var(--cdc-border)] p-4">
              <Link href={'/backoffice/jobs/' + encodeURIComponent(job.id)} className="font-semibold underline">{job.jobName}</Link>
              <p className="mt-1 text-xs text-neutral-500">Recorded: {objective.sourceStatus} · {objective.stage || 'Reconcile stage'}</p>
              <h3 className="mt-3 font-semibold">{objective.title}</h3>
              <p className="mt-1 text-sm">{objective.nextAction}</p>
              <p className="mt-2 text-sm">Suggested owner: {objective.owner}</p>
              {job.dueDate ? <p className="mt-1 text-sm">Requested date: {job.dueDate.slice(0, 10)}</p> : null}
              {objective.recordedBlocker ? <p className="mt-2 whitespace-pre-wrap break-words text-sm">Recorded blocker: {objective.recordedBlocker}</p> : null}
              <p className="mt-2 text-sm text-neutral-500">Done when: {objective.evidence}</p>
            </li>
          ))}
        </ul>
      </> : <p className="mt-6 text-sm">Live objectives unavailable. No counts inferred.</p>}
      <div className="mt-12 border-t border-[var(--cdc-border)] pt-6">
        <h2 className="text-xl font-semibold">Portal design preview</h2>
        <p className="mt-2 text-sm text-neutral-500">Synthetic example only — no actual order, payment, assignment or customer access. Read-only staff preview.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {client ? <ClientObjectiveCard view={client} /> : null}
          {operator ? <OperatorObjectiveCard view={operator} /> : null}
        </div>
      </div>
    </StaffPage>
  )
}
