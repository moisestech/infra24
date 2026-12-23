import React from 'react'

const ACTIVITY_LABELS: Record<string, string> = {
  opening: 'Opening',
  shift: 'Shift coverage',
  break: 'Break',
  technical: 'Technical support',
  coordination: 'Coordination',
}

export type HoursRecord = {
  id: string
  clerkUserId: string
  activity: string
  startedAt: string
  endedAt: string
  reviewState: string
}

export function HoursReview({
  records,
  coordinator,
  onApprove,
}: {
  records: HoursRecord[]
  coordinator: boolean
  onApprove?: (id: string) => void
}) {
  return (
    <section className="mt-6 space-y-3">
      <h2 className="text-lg font-medium">Actual hours</h2>
      <p className="text-sm leading-6">Approved hours are separate from scheduled assignments.</p>
      {records.length === 0 ? (
        <p className="text-sm leading-6">No working hours are recorded.</p>
      ) : (
        <ul className="list-none space-y-2 pl-0">
          {records.map((item) => (
            <li key={item.id} className="rounded-md border p-3 text-sm">
              <p className="font-medium">{item.clerkUserId || 'Pending identity'}</p>
              <p>
                {ACTIVITY_LABELS[item.activity] || item.activity} · {item.reviewState === 'approved' ? 'Approved' : 'Submitted'}
              </p>
              <p>
                {item.startedAt} to {item.endedAt}
              </p>
              {coordinator && item.reviewState === 'submitted' && onApprove ? (
                <button type="button" className="mt-2 rounded-md border px-4 py-3 text-sm" onClick={() => onApprove(item.id)}>
                  Approve hours
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function AccessNotice({ kind, message }: { kind: 'loading' | 'denied' | 'error'; message: string }) {
  return (
    <p className="mt-6 text-sm leading-6" role={kind === 'loading' ? 'status' : 'alert'}>
      {message}
    </p>
  )
}
