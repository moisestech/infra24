import type { ReactNode } from 'react'
import type { ClientObjectiveView, OperatorObjectiveView } from '@/lib/dcc/fabrication-os/objectives'

const panel = 'rounded-2xl border border-[var(--cdc-border)] p-4 sm:p-5'
const muted = 'text-sm leading-relaxed text-neutral-600 dark:text-neutral-300'
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-xs uppercase tracking-wide text-neutral-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{children}</dd></div>
}
export function ClientObjectiveCard({ view }: { view: ClientObjectiveView }) {
  return (
    <section className={panel} aria-label="Client project">
      <p className="text-xs uppercase tracking-wide text-neutral-500">{view.jobCode} · Client view</p>
      <h2 className="mt-2 text-xl font-semibold">{view.projectTitle}</h2>
      <p className="mt-2 text-sm font-medium">{view.onHold ? 'On hold' : view.phase}</p>
      <div className="mt-4 border-t border-[var(--cdc-border)] pt-4">
        <p className="text-xs uppercase tracking-wide text-neutral-500">Current objective</p>
        <h3 className="mt-1 text-lg font-semibold">{view.objective.title}</h3>
        <p className={muted}>{view.objective.nextAction}</p>
        <p className="mt-2 text-sm font-medium">Next action owner: {view.objective.owner}</p>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        <Field label="Material">{view.materialSummary || 'To confirm'}</Field>
        <Field label="Quantity">{view.quantity ?? 'To confirm'}</Field>
        <Field label="Requested date">{view.requestedDeadline || 'Not specified'}</Field>
        <Field label="Payment">{view.paymentState}</Field>
      </dl>
      {view.scope ? <p className={muted + ' mt-4'}>{view.scope}</p> : null}
      {view.quoteLines.length > 0 ? <div className="mt-4 border-t border-[var(--cdc-border)] pt-3">
        <p className="text-sm font-semibold">Quote items</p>
        <ul className="mt-2 space-y-1 text-sm">{view.quoteLines.map((line, i) => <li key={i} className="flex justify-between gap-3"><span>{line.label}</span><span>${line.amount.toFixed(2)}</span></li>)}</ul>
      </div> : null}
    </section>
  )
}
export function OperatorObjectiveCard({ view }: { view: OperatorObjectiveView }) {
  return (
    <section className={panel} aria-label="Operator assignment">
      <p className="text-xs uppercase tracking-wide text-neutral-500">{view.jobCode} · Run {view.runNumber}</p>
      <h2 className="mt-2 text-xl font-semibold">{view.status}</h2>
      <p className="mt-4 text-xs uppercase tracking-wide text-neutral-500">Next action</p>
      <p className="mt-1 text-base font-medium">{view.nextAction}</p>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        <Field label="File revision">{view.fileVersion || 'Not supplied'}</Field>
        <Field label="Material">{view.material || 'To confirm'}</Field>
        <Field label="Color">{view.color || 'To confirm'}</Field>
        <Field label="Quantity">{view.quantity ?? 'To confirm'}</Field>
        <Field label="Estimated time">{view.estimatedMinutes == null ? 'Not estimated' : view.estimatedMinutes + ' min'}</Field>
        <Field label="QC">{view.qcState || 'Not recorded'}</Field>
      </dl>
      <p className={muted + ' mt-4'}>Only the assigned run is shown. Confirm the approved machine, file and material before any print.</p>
    </section>
  )
}
