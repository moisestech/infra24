'use client'

import { useCallback, useEffect, useState } from 'react'
import { OPS_BUILD } from '@/lib/ops/build-info'

const VIEWS = ['Schedule', 'Availability', 'Actions'] as const
type View = (typeof VIEWS)[number]

type Assignment = {
  id: string
  clerkUserId: string
  startsAt: string
  endsAt: string
  state: string
  revision: number
  roomId: string
}

type AvailabilityRow = {
  id: string
  clerkUserId: string
  sourceKey: string
  verification: string
  receivedAt: string
  recordedBy: string
  source: string
  rules: { weekday: number | null; onDate: string | null; startsAt: string | null; endsAt: string | null; state: string }[]
  exceptions: { startsOn: string; endsOn: string; state: string }[]
}

type WorkspaceData = {
  role: 'coordinator' | 'reviewer' | 'fellow'
  actorId: string
  rooms: { id: string; name: string; requiredStaff: number }[]
  operatingDays: { roomId: string; serviceDate: string; opensAt: string; closesAt: string }[]
  closures: { startsOn: string; endsOn: string }[]
  assignments: Assignment[]
  availability: AvailabilityRow[]
  coverage: {
    requiredHours: number
    acceptedHours: number
    approvedHours: number
    proposedHours: number
    scheduledHours: number
    gapHours: number
  }
  conflicts: string[]
  actions: { key: string; label: string }[]
  responses: { expected: number; submitted: number }
}

type ImportPreview = {
  insert: string[]
  duplicate: string[]
  unresolved: string[]
  provenance: string
  summary: { received: number; insert: number; duplicate: number; unresolved: number; provenance: string }
}

function weekDates(anchor: string) {
  const start = new Date(`${anchor}T12:00:00Z`)
  const mondayOffset = (start.getUTCDay() + 6) % 7
  start.setUTCDate(start.getUTCDate() - mondayOffset)
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start)
    date.setUTCDate(start.getUTCDate() + index)
    return date.toISOString().slice(0, 10)
  })
}

export function OperationsWorkspace({ slug }: { slug: string }) {
  const [view, setView] = useState<View>('Schedule')
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [message, setMessage] = useState('Loading saved operations records.')
  const [weekAnchor, setWeekAnchor] = useState('2026-12-07')
  const [importBody, setImportBody] = useState<{ provenance: string; rows: unknown[] } | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const coordinator = data?.role === 'coordinator'

  const load = useCallback(async () => {
    const response = await fetch(`/api/organizations/${slug}/operations`)
    const payload = await response.json()
    if (!response.ok) {
      setData(null)
      setMessage(payload.error || 'Request denied')
      return
    }
    setData(payload)
    setMessage('Records loaded from the local operations database.')
  }, [slug])

  useEffect(() => {
    void load()
  }, [load])

  async function submit(body: Record<string, unknown>, success: string) {
    const response = await fetch(`/api/organizations/${slug}/operations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const payload = await response.json()
    if (!response.ok) {
      setMessage(payload.error || 'Request denied')
      return null
    }
    setMessage(success)
    await load()
    return payload
  }

  const days = weekDates(weekAnchor)

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-6">
      <p className="text-sm text-neutral-500">DMINTI institutional operations</p>
      <h1 className="mt-1 text-2xl font-semibold">Coordinator workspace</h1>
      <p className="mt-3 text-sm leading-6">{message}</p>
      <div className="mt-4 flex gap-2" role="tablist">
        {VIEWS.map((item) => (
          <button
            key={item}
            type="button"
            className="rounded-md border px-4 py-3 text-sm"
            role="tab"
            aria-selected={view === item}
            onClick={() => setView(item)}
          >
            {item}
          </button>
        ))}
      </div>

      {view === 'Schedule' && data && (
        <section className="mt-6 space-y-4">
          <h2 className="text-lg font-medium">Schedule</h2>
          <p className="text-sm leading-6">
            Required {data.coverage.requiredHours}h · Scheduled {data.coverage.scheduledHours}h · Accepted {data.coverage.acceptedHours}h · Proposed {data.coverage.proposedHours}h · Gap {data.coverage.gapHours}h
          </p>
          <p className="text-sm leading-6">
            {data.conflicts.length > 0
              ? `Conflicts on ${data.conflicts.length} saved assignments. Saved hours stay as entered.`
              : 'No overlapping accepted assignments.'}
          </p>
          <label className="block text-sm">
            Week of
            <input
              type="date"
              value={weekAnchor}
              className="mt-1 w-full rounded-md border px-3 py-3"
              onChange={(event) => setWeekAnchor(event.target.value)}
            />
          </label>
          <div className="grid gap-2 sm:grid-cols-7">
            {days.map((day) => (
              <section key={day} className="rounded-md border p-2">
                <h3 className="text-sm font-medium">{day}</h3>
                {data.operatingDays
                  .filter((item) => item.serviceDate === day)
                  .map((item) => (
                    <p key={`${item.roomId}-${day}`} className="mt-2 text-xs text-neutral-500">
                      Open {item.opensAt.slice(0, 5)}–{item.closesAt.slice(0, 5)}
                    </p>
                  ))}
                {data.assignments
                  .filter((item) => item.startsAt.slice(0, 10) === day)
                  .map((item) => (
                    <article key={item.id} className="mt-2 rounded-md border p-2 text-xs leading-5">
                      <p>{item.clerkUserId}</p>
                      <p>
                        {item.startsAt.slice(11, 16)}–{item.endsAt.slice(11, 16)}
                      </p>
                      <p>{item.state}{data.conflicts.includes(item.id) ? ' · conflict' : ''}</p>
                    </article>
                  ))}
              </section>
            ))}
          </div>
          <ul className="space-y-3">
            {data.assignments.map((item) => (
              <li key={item.id} className="rounded-md border p-3 text-sm">
                <p>
                  {item.clerkUserId} · {item.state} · revision {item.revision}
                  {data.conflicts.includes(item.id) ? ' · conflict' : ''}
                </p>
                <p className="text-neutral-500">
                  {item.startsAt} to {item.endsAt}
                </p>
                {coordinator && (
                  <form
                    className="mt-3 flex flex-wrap gap-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      const form = new FormData(event.currentTarget)
                      void submit(
                        {
                          action: 'edit',
                          assignmentId: item.id,
                          revision: item.revision,
                          endsAt: String(form.get('endsAt') || ''),
                        },
                        'Assignment hours saved.'
                      )
                    }}
                  >
                    <input name="endsAt" defaultValue={item.endsAt} aria-label="End time" className="rounded-md border px-3 py-3" />
                    <button type="submit" className="rounded-md border px-4 py-3">Save hours</button>
                    {item.state === 'proposed' && (
                      <button
                        type="button"
                        className="rounded-md border px-4 py-3"
                        onClick={() => void submit({ action: 'accept', assignmentId: item.id, revision: item.revision }, 'Assignment accepted.')}
                      >
                        Accept
                      </button>
                    )}
                    {item.state === 'accepted' && (
                      <button
                        type="button"
                        className="rounded-md border px-4 py-3"
                        onClick={() => void submit({ action: 'approve', assignmentId: item.id, revision: item.revision }, 'Assignment approved.')}
                      >
                        Approve
                      </button>
                    )}
                    {item.state === 'approved' && (
                      <button
                        type="button"
                        className="rounded-md border px-4 py-3"
                        onClick={() => void submit({ action: 'publish', assignmentId: item.id, revision: item.revision }, 'Roster revision published.')}
                      >
                        Publish
                      </button>
                    )}
                  </form>
                )}
              </li>
            ))}
          </ul>
          {coordinator && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                void submit(
                  {
                    action: 'propose',
                    roomId: String(form.get('roomId') || ''),
                    subjectId: String(form.get('subjectId') || ''),
                    startsAt: String(form.get('startsAt') || ''),
                    endsAt: String(form.get('endsAt') || ''),
                  },
                  'Assignment proposed.'
                )
              }}
            >
              <h3 className="text-base font-medium">Propose an assignment</h3>
              <select name="roomId" aria-label="Room" className="w-full rounded-md border px-3 py-3" defaultValue={data.rooms[0]?.id || ''}>
                {data.rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} · {room.requiredStaff} people
                  </option>
                ))}
              </select>
              <input name="subjectId" aria-label="Fellow id" placeholder="Synthetic fellow id" className="w-full rounded-md border px-3 py-3" />
              <input name="startsAt" aria-label="Start" placeholder="2026-12-12T16:00:00Z" className="w-full rounded-md border px-3 py-3" />
              <input name="endsAt" aria-label="End" placeholder="2026-12-12T21:00:00Z" className="w-full rounded-md border px-3 py-3" />
              <button type="submit" className="rounded-md border px-4 py-3 text-sm">Propose assignment</button>
            </form>
          )}
          {coordinator && data.rooms[0] && (
            <div className="grid gap-4 md:grid-cols-3">
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  const form = new FormData(event.currentTarget)
                  void submit(
                    {
                      action: 'operating-day',
                      roomId: String(form.get('roomId') || ''),
                      serviceDate: String(form.get('serviceDate') || ''),
                      opensAt: String(form.get('opensAt') || ''),
                      closesAt: String(form.get('closesAt') || ''),
                    },
                    'Operating hours saved.'
                  )
                }}
              >
                <h3 className="font-medium">Operating hours</h3>
                <select name="roomId" aria-label="Operating room" className="w-full rounded-md border px-3 py-3" defaultValue={data.rooms[0].id}>
                  {data.rooms.map((room) => (
                    <option key={room.id} value={room.id}>{room.name}</option>
                  ))}
                </select>
                <input name="serviceDate" type="date" aria-label="Service date" defaultValue="2026-12-12" className="w-full rounded-md border px-3 py-3" />
                <input name="opensAt" aria-label="Opens" defaultValue="16:00" className="w-full rounded-md border px-3 py-3" />
                <input name="closesAt" aria-label="Closes" defaultValue="23:00" className="w-full rounded-md border px-3 py-3" />
                <button type="submit" className="rounded-md border px-4 py-3 text-sm">Save hours</button>
              </form>
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  const form = new FormData(event.currentTarget)
                  void submit(
                    {
                      action: 'required-staff',
                      roomId: String(form.get('roomId') || ''),
                      requiredStaff: Number(form.get('requiredStaff') || 1),
                    },
                    'Room staffing saved.'
                  )
                }}
              >
                <h3 className="font-medium">People needed</h3>
                <select name="roomId" aria-label="Staffing room" className="w-full rounded-md border px-3 py-3" defaultValue={data.rooms[0].id}>
                  {data.rooms.map((room) => (
                    <option key={room.id} value={room.id}>{room.name}</option>
                  ))}
                </select>
                <input name="requiredStaff" type="number" min={1} max={20} defaultValue={data.rooms[0].requiredStaff} aria-label="People needed" className="w-full rounded-md border px-3 py-3" />
                <button type="submit" className="rounded-md border px-4 py-3 text-sm">Save staffing</button>
              </form>
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  const form = new FormData(event.currentTarget)
                  void submit(
                    {
                      action: 'closure',
                      startsOn: String(form.get('startsOn') || ''),
                      endsOn: String(form.get('endsOn') || ''),
                    },
                    'Holiday closure saved.'
                  )
                }}
              >
                <h3 className="font-medium">Holiday closure</h3>
                <input name="startsOn" type="date" aria-label="Closure start" defaultValue="2026-12-24" className="w-full rounded-md border px-3 py-3" />
                <input name="endsOn" type="date" aria-label="Closure end" defaultValue="2026-12-26" className="w-full rounded-md border px-3 py-3" />
                <button type="submit" className="rounded-md border px-4 py-3 text-sm">Save closure</button>
              </form>
            </div>
          )}
          {data.closures.length > 0 && (
            <ul className="text-sm">
              {data.closures.map((item) => (
                <li key={`${item.startsOn}-${item.endsOn}`}>Closed {item.startsOn} through {item.endsOn}, including both dates.</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {view === 'Availability' && data && (
        <section className="mt-6 space-y-4">
          <h2 className="text-lg font-medium">Availability</h2>
          <p className="text-sm leading-6">
            {data.responses.submitted} of {data.responses.expected} fellows have a saved response. Unknown availability stays unknown. A response is not an accepted shift.
          </p>
          <ul className="space-y-3">
            {data.availability.map((item) => (
              <li key={item.id} className="rounded-md border p-3 text-sm leading-6">
                <p>{item.clerkUserId} · {item.sourceKey} · {item.verification}</p>
                <p className="text-neutral-500">Received {item.receivedAt || 'unrecorded'} · {item.source} · recorded by {item.recordedBy}</p>
                {item.rules.map((rule, index) => (
                  <p key={`${item.id}-rule-${index}`}>
                    {rule.onDate ? `Date ${rule.onDate}` : `Weekday ${rule.weekday}`} · {rule.state}
                    {rule.startsAt ? ` · ${rule.startsAt.slice(0, 5)}–${rule.endsAt?.slice(0, 5)}` : ''}
                  </p>
                ))}
                {item.exceptions.map((exception, index) => (
                  <p key={`${item.id}-exception-${index}`}>Exception {exception.startsOn} through {exception.endsOn} · {exception.state}</p>
                ))}
              </li>
            ))}
            {data.availability.length === 0 && <li className="text-sm">No availability is saved for this session.</li>}
          </ul>
          {(coordinator || data.role === 'fellow') && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                void submit(
                  {
                    action: 'availability',
                    subjectId: String(form.get('subjectId') || data.actorId),
                    sourceKey: String(form.get('sourceKey') || ''),
                    weekday: String(form.get('weekday') || ''),
                    onDate: String(form.get('onDate') || ''),
                    startsAt: String(form.get('startsAt') || ''),
                    endsAt: String(form.get('endsAt') || ''),
                    state: String(form.get('state') || 'confirmed'),
                    exceptionStartsOn: String(form.get('exceptionStartsOn') || ''),
                    exceptionEndsOn: String(form.get('exceptionEndsOn') || ''),
                    exceptionState: String(form.get('exceptionState') || ''),
                  },
                  'Availability saved.'
                )
              }}
            >
              <h3 className="font-medium">{data.role === 'fellow' ? 'Your availability' : 'Coordinator-assisted entry'}</h3>
              <input name="subjectId" aria-label="Availability subject" defaultValue={data.actorId} className="w-full rounded-md border px-3 py-3" readOnly={data.role === 'fellow'} />
              <input name="sourceKey" aria-label="Source key" placeholder="source key" className="w-full rounded-md border px-3 py-3" />
              <input name="weekday" aria-label="Weekday" placeholder="weekday 0-6" className="w-full rounded-md border px-3 py-3" />
              <input name="onDate" type="date" aria-label="Specific date" className="w-full rounded-md border px-3 py-3" />
              <input name="startsAt" aria-label="Available from" placeholder="11:00" className="w-full rounded-md border px-3 py-3" />
              <input name="endsAt" aria-label="Available until" placeholder="18:00" className="w-full rounded-md border px-3 py-3" />
              <select name="state" aria-label="Availability state" className="w-full rounded-md border px-3 py-3" defaultValue="confirmed">
                <option value="unknown">unknown</option>
                <option value="tentative">tentative</option>
                <option value="confirmed">confirmed</option>
                <option value="unavailable">unavailable</option>
              </select>
              <input name="exceptionStartsOn" type="date" aria-label="Exception start" className="w-full rounded-md border px-3 py-3" />
              <input name="exceptionEndsOn" type="date" aria-label="Exception end" className="w-full rounded-md border px-3 py-3" />
              <select name="exceptionState" aria-label="Exception state" className="w-full rounded-md border px-3 py-3" defaultValue="">
                <option value="">No exception</option>
                <option value="unavailable">unavailable</option>
                <option value="tentative">tentative</option>
                <option value="confirmed">confirmed</option>
              </select>
              <button type="submit" className="rounded-md border px-4 py-3 text-sm">Save availability</button>
            </form>
          )}
          {coordinator && (
            <section className="space-y-3">
              <h3 className="font-medium">Local import</h3>
              <input
                type="file"
                accept="application/json,.json"
                aria-label="Local availability file"
                className="block text-sm"
                onChange={async (event) => {
                  const file = event.target.files?.[0]
                  setPreview(null)
                  if (!file) return
                  const text = await file.text()
                  if (/https?:|drive\.google|docs\.google/i.test(text)) {
                    setImportBody(null)
                    setMessage('Choose a local file. This workspace does not fetch a remote register.')
                    return
                  }
                  try {
                    const parsed = JSON.parse(text)
                    setImportBody({ provenance: file.name, rows: Array.isArray(parsed.rows) ? parsed.rows : [] })
                    setMessage(`Read ${file.name}. Preview it before anything is written.`)
                  } catch {
                    setImportBody(null)
                    setMessage('That file is not valid JSON.')
                  }
                }}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-md border px-4 py-3 text-sm"
                  disabled={!importBody}
                  onClick={async () => {
                    if (!importBody) return
                    const response = await fetch(`/api/organizations/${slug}/operations`, {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({ action: 'import-preview', ...importBody }),
                    })
                    const payload = await response.json()
                    if (!response.ok) {
                      setMessage(payload.error || 'Request denied')
                      return
                    }
                    setPreview(payload)
                    setMessage('Import preview is ready. Nothing was written.')
                  }}
                >
                  Preview import
                </button>
                <button
                  type="button"
                  className="rounded-md border px-4 py-3 text-sm"
                  disabled={!preview || !importBody}
                  onClick={() => {
                    if (!importBody) return
                    void submit(
                      { action: 'import-confirm', confirm: true, ...importBody },
                      'Confirmed import written to the local operations database.'
                    )
                  }}
                >
                  Confirm import
                </button>
              </div>
              {preview && (
                <div className="text-sm leading-6">
                  <p>Provenance {preview.provenance}</p>
                  <p>
                    Received {preview.summary.received} · insert {preview.summary.insert} · duplicate {preview.summary.duplicate} · unresolved {preview.summary.unresolved}
                  </p>
                  <p>Duplicates: {preview.duplicate.join(', ') || 'none'}</p>
                  <p>Unresolved identities: {preview.unresolved.join(', ') || 'none'}</p>
                </div>
              )}
            </section>
          )}
        </section>
      )}

      {view === 'Actions' && data && (
        <section className="mt-6 space-y-3">
          <h2 className="text-lg font-medium">Actions</h2>
          {data.actions.length === 0 && <p className="text-sm">Nothing is waiting on a coordinator.</p>}
          <ul className="space-y-2">
            {data.actions.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  className="w-full rounded-md border px-4 py-3 text-left text-sm"
                  onClick={() => setView(item.key === 'availability-missing' ? 'Availability' : 'Schedule')}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-8 text-xs text-neutral-500">
        {OPS_BUILD.version} · {OPS_BUILD.commit} · {OPS_BUILD.environment} · schema {OPS_BUILD.schema}
      </footer>
    </main>
  )
}
