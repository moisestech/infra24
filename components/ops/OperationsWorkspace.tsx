'use client'

import { useCallback, useEffect, useState } from 'react'
import { useClerk } from '@clerk/nextjs'
import { OPS_BUILD } from '@/lib/ops/build-info'
import { AccessNotice, HoursReview } from '@/components/ops/HoursReview'
import { TodayBoard, stateLabel, clock, type ServiceDay } from '@/components/ops/TodayBoard'
import { approvedHoursReport } from '@/lib/ops/schedule'

const VIEWS = ['Today', 'Week', 'Month', 'Availability', 'Team', 'Actions', 'Attendance', 'Reports'] as const
type View = (typeof VIEWS)[number]

type Assignment = {
  id: string
  clerkUserId: string
  staffId?: string
  staffLabel?: string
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
  identities?: { id: string; label: string; identityState: string; clerkUserId: string | null }[]
  serviceDays?: ServiceDay[]
  coverage: {
    requiredHours: number
    coveredHours?: number
    uncoveredHours?: number
    acceptedHours: number
    approvedHours: number
    proposedHours: number
    scheduledHours: number
    gapHours: number
  }
  conflicts: string[]
  actions: { key: string; label: string }[]
  responses: { expected: number; submitted: number }
  members: { clerkUserId: string; role: string; active: boolean }[]
  attendance: { id: string; roomId: string; recordedAt: string; entries: number; reversesEventId: string | null }[]
  checklists: { id: string; roomId: string; serviceDate: string; kind: string; completedBy: string }[]
  incidents: { id: string; roomId: string | null; summary: string; state: string }[]
  workingHours: { id: string; clerkUserId: string; activity: string; startedAt: string; endedAt: string; reviewState: string }[]
}

type ImportPreview = {
  insert: string[]
  duplicate: string[]
  unresolved: string[]
  provenance: string
  summary: { received: number; insert: number; duplicate: number; unresolved: number; provenance: string }
}

function shiftMonth(anchor: string, delta: number) {
  const [year, month] = anchor.slice(0, 7).split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1 + delta, 1))
  return date.toISOString().slice(0, 10)
}

function monthDates(anchor: string) {
  const [year, month] = anchor.slice(0, 7).split('-').map(Number)
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1, index + 1))
    return date.toISOString().slice(0, 10)
  })
}

function monthLabel(anchor: string) {
  return new Date(`${anchor.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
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

export function OperationsWorkspace({
  slug,
  commit,
  environment,
}: {
  slug: string
  commit: string
  environment: string
}) {
  const { signOut } = useClerk()
  const [view, setView] = useState<View>('Today')
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [message, setMessage] = useState('Loading saved operations records.')
  const [weekAnchor, setWeekAnchor] = useState('2026-12-07')
  const [monthAnchor, setMonthAnchor] = useState('2026-12-01')
  const [todayDate, setTodayDate] = useState('2026-12-08')
  const [importBody, setImportBody] = useState<{ provenance: string; rows: unknown[] } | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [issuedPath, setIssuedPath] = useState('')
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
    <main className="mx-auto min-h-screen max-w-5xl overflow-x-hidden px-4 py-6">
      <p className="text-sm text-neutral-500">{slug} institutional operations</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Coordinator workspace</h1>
        <button
          type="button"
          className="rounded-md border px-4 py-3 text-sm"
          onClick={() => {
            void signOut().finally(() => {
              window.location.assign('/sign-in')
            })
          }}
        >
          Sign out
        </button>
      </div>
      <p className="mt-3 text-sm leading-6" role="status">{message}</p>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist">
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

      {!data && (
        <AccessNotice
          kind={message.startsWith('Loading') ? 'loading' : 'denied'}
          message={message.startsWith('Loading') ? 'Loading saved operations records.' : message || 'Request denied'}
        />
      )}

      {view === 'Today' && data && (
        <>
          <TodayBoard
            day={(data.serviceDays || []).find((item) => item.serviceDate === todayDate) || null}
            todayDate={todayDate}
            onDate={(value) => setTodayDate(value)}
            nowIso={new Date().toISOString()}
            openingRecorded={data.checklists.some((item) => item.serviceDate === todayDate && item.kind === 'opening')}
            maintenance={data.incidents.filter((item) => item.state === 'open').map((item) => ({ id: item.id, summary: item.summary }))}
            attendanceCount={(() => {
              const events = data.attendance.filter((item) => item.recordedAt.slice(0, 10) === todayDate)
              if (events.length === 0) return null
              const reversed = new Set(events.map((item) => item.reversesEventId).filter(Boolean))
              return events.reduce((sum, item) => (item.reversesEventId || reversed.has(item.id) ? sum : sum + item.entries), 0)
            })()}
          />
          <HoursReview
            records={data.workingHours}
            coordinator={coordinator}
            onApprove={(hoursId) => {
              void submit({ action: 'approve-hours', hoursId }, 'Working hours approved.')
            }}
          />
          <form
            className="mt-6 space-y-2"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              void submit(
                {
                  action: 'working-hours',
                  subjectId: data.actorId,
                  activity: String(form.get('activity') || 'shift'),
                  startedAt: `${todayDate}T16:00:00Z`,
                  endedAt: `${todayDate}T20:00:00Z`,
                },
                'Working hours submitted.'
              )
            }}
          >
            <h2 className="text-lg font-medium">Submit working hours</h2>
            <select name="activity" aria-label="Activity" className="w-full rounded-md border px-3 py-3" defaultValue="shift">
              <option value="opening">Opening</option>
              <option value="shift">Shift coverage</option>
              <option value="break">Break</option>
              <option value="technical">Technical support</option>
              <option value="coordination">Coordination</option>
            </select>
            <button type="submit" className="rounded-md border px-4 py-3 text-sm">Submit hours</button>
          </form>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              void submit(
                {
                  action: 'attendance',
                  roomId: String(form.get('roomId') || data.rooms[0]?.id || ''),
                  entries: Number(form.get('entries') || 1),
                },
                'Attendance recorded.'
              )
            }}
          >
            <h2 className="text-lg font-medium">Attendance count</h2>
            <input name="entries" type="number" min={1} aria-label="Entries" defaultValue={1} className="w-full rounded-md border px-3 py-3" />
            <button type="submit" className="rounded-md border px-4 py-3 text-sm">Record entries</button>
          </form>
          {coordinator && (
            <div className="space-y-2">
              <button
                type="button"
                className="rounded-md border px-4 py-3 text-sm"
                onClick={() => {
                  const roomId = data.rooms[0]?.id
                  if (!roomId) return
                  void submit({ action: 'checklist', roomId, serviceDate: todayDate, kind: 'opening' }, 'Opening checklist saved.')
                }}
              >
                Save opening checklist
              </button>
            </div>
          )}
        </>
      )}

      {view === 'Month' && data && (
        <section className="mt-6 space-y-4">
          <h2 className="text-lg font-medium">{monthLabel(monthAnchor)}</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-md border px-4 py-3 text-sm" onClick={() => setMonthAnchor((value) => shiftMonth(value, -1))}>
              Previous month
            </button>
            <button type="button" className="rounded-md border px-4 py-3 text-sm" onClick={() => setMonthAnchor((value) => shiftMonth(value, 1))}>
              Next month
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthDates(monthAnchor).map((day) => (
              <section key={day} className="min-w-0 rounded-md border p-1">
                <h3 className="text-xs font-medium">{day.slice(8)}</h3>
                {data.assignments
                  .filter((item) => item.startsAt.slice(0, 10) === day)
                  .map((item) => (
                    <p key={item.id} className="truncate rounded-sm bg-yellow-100 px-1 text-xs">{stateLabel(item.state)}</p>
                  ))}
              </section>
            ))}
          </div>
        </section>
      )}

      {view === 'Week' && data && (
        <section className="mt-6 space-y-4">
          <h2 className="text-lg font-medium">Week</h2>
          <p className="text-sm leading-6">
            Required {data.coverage.requiredHours}h · Scheduled {data.coverage.scheduledHours}h · Accepted {data.coverage.acceptedHours}h · Proposed {data.coverage.proposedHours}h · Gap {data.coverage.gapHours}h
          </p>
          <p className="text-sm leading-6">
            {data.conflicts.length > 0
              ? `Personal conflicts on ${data.conflicts.length} saved assignments. Saved hours stay as entered.`
              : 'No personal conflicts.'}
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
                    <article key={item.id} className="mt-2 rounded-md border border-yellow-300 bg-yellow-100 p-2 text-xs leading-5">
                      <p>{item.staffLabel || item.clerkUserId}</p>
                      <p>
                        {clock(item.startsAt)}–{clock(item.endsAt)}
                      </p>
                      <p>{stateLabel(item.state)}{data.conflicts.includes(item.id) ? ' · conflict' : ''}</p>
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
                    {['proposed', 'accepted', 'approved', 'published'].includes(item.state) && (
                      <button
                        type="button"
                        className="rounded-md border px-4 py-3"
                        onClick={() => {
                          if (!window.confirm('Cancel this assignment? The saved history stays.')) return
                          void submit({ action: 'cancel', assignmentId: item.id, revision: item.revision }, 'Assignment cancelled.')
                        }}
                      >
                        Cancel
                      </button>
                    )}
                  </form>
                )}
                {coordinator && ['proposed', 'accepted', 'approved', 'published'].includes(item.state) && (
                  <form
                    className="mt-3 space-y-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      if (!window.confirm('Replace this assignment? The earlier shift stays in the history.')) return
                      const form = new FormData(event.currentTarget)
                      void submit(
                        {
                          action: 'replace',
                          assignmentId: item.id,
                          revision: item.revision,
                          roomId: item.roomId,
                          subjectId: String(form.get('subjectId') || item.clerkUserId),
                          startsAt: String(form.get('startsAt') || item.startsAt),
                          endsAt: String(form.get('endsAt') || item.endsAt),
                        },
                        'Assignment replaced.'
                      )
                    }}
                  >
                    <input name="subjectId" aria-label="Replacement person" defaultValue={item.clerkUserId} className="w-full rounded-md border px-3 py-3" />
                    <input name="startsAt" aria-label="Replacement start" defaultValue={item.startsAt} className="w-full rounded-md border px-3 py-3" />
                    <input name="endsAt" aria-label="Replacement end" defaultValue={item.endsAt} className="w-full rounded-md border px-3 py-3" />
                    <button type="submit" className="rounded-md border px-4 py-3">Replace</button>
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
                void submit({ action: 'register-fellow', label: String(form.get('label') || '') }, 'Pending fellow registered.')
              }}
            >
              <h3 className="text-base font-medium">Register a fellow</h3>
              <p className="text-sm leading-6">This stays pending until that person signs up. It does not create a login.</p>
              <input name="label" aria-label="Pending fellow" placeholder="fellow-c" className="w-full rounded-md border px-3 py-3" />
              <button type="submit" className="rounded-md border px-4 py-3 text-sm">Register fellow</button>
            </form>
          )}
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
                  onClick={() => setView(item.key === 'availability-missing' ? 'Availability' : 'Week')}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view === 'Team' && data && (
        <section className="mt-6 space-y-3">
          <h2 className="text-lg font-medium">Team</h2>
          <ul className="space-y-2 text-sm">
            {data.members.map((member) => (
              <li key={member.clerkUserId} className="rounded-md border p-3">
                {member.clerkUserId} · {member.role} · {member.active ? 'active' : 'inactive'}
              </li>
            ))}
          </ul>
        </section>
      )}

      {view === 'Attendance' && data && coordinator && (
        <section className="mt-6 space-y-4">
          <h2 className="text-lg font-medium">Attendance</h2>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              void submit(
                {
                  action: 'attendance',
                  roomId: String(form.get('roomId') || ''),
                  entries: Number(form.get('entries') || 1),
                  reversesEventId: String(form.get('reversesEventId') || ''),
                },
                'Attendance recorded.'
              )
            }}
          >
            <select name="roomId" aria-label="Attendance room" className="w-full rounded-md border px-3 py-3" defaultValue={data.rooms[0]?.id || ''}>
              {data.rooms.map((room) => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
            </select>
            <input name="entries" type="number" min={1} aria-label="Entries" defaultValue={1} className="w-full rounded-md border px-3 py-3" />
            <input name="reversesEventId" aria-label="Reverses event" placeholder="Event to correct" className="w-full rounded-md border px-3 py-3" />
            <button type="submit" className="rounded-md border px-4 py-3 text-sm">Record entries</button>
          </form>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              void submit(
                {
                  action: 'checklist',
                  roomId: String(form.get('roomId') || ''),
                  serviceDate: String(form.get('serviceDate') || ''),
                  kind: String(form.get('kind') || ''),
                },
                'Checklist saved.'
              )
            }}
          >
            <select name="roomId" aria-label="Checklist room" className="w-full rounded-md border px-3 py-3" defaultValue={data.rooms[0]?.id || ''}>
              {data.rooms.map((room) => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
            </select>
            <input name="serviceDate" type="date" aria-label="Checklist date" defaultValue="2026-12-12" className="w-full rounded-md border px-3 py-3" />
            <select name="kind" aria-label="Checklist kind" className="w-full rounded-md border px-3 py-3" defaultValue="opening">
              <option value="opening">opening</option>
              <option value="closing">closing</option>
            </select>
            <button type="submit" className="rounded-md border px-4 py-3 text-sm">Save checklist</button>
          </form>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              void submit(
                {
                  action: 'incident',
                  roomId: String(form.get('roomId') || ''),
                  summary: String(form.get('summary') || ''),
                },
                'Incident recorded.'
              )
            }}
          >
            <select name="roomId" aria-label="Incident room" className="w-full rounded-md border px-3 py-3" defaultValue={data.rooms[0]?.id || ''}>
              {data.rooms.map((room) => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
            </select>
            <input name="summary" aria-label="Incident summary" className="w-full rounded-md border px-3 py-3" />
            <button type="submit" className="rounded-md border px-4 py-3 text-sm">Record incident</button>
          </form>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              void submit(
                {
                  action: 'working-hours',
                  subjectId: String(form.get('subjectId') || data.actorId),
                  activity: String(form.get('activity') || 'shift'),
                  startedAt: String(form.get('startedAt') || ''),
                  endedAt: String(form.get('endedAt') || ''),
                },
                'Working hours recorded.'
              )
            }}
          >
            <input name="subjectId" aria-label="Hours person" defaultValue={data.actorId} className="w-full rounded-md border px-3 py-3" />
            <select name="activity" aria-label="Activity" className="w-full rounded-md border px-3 py-3" defaultValue="shift">
              <option value="opening">opening</option>
              <option value="shift">shift</option>
              <option value="break">break</option>
              <option value="technical">technical</option>
              <option value="coordination">coordination</option>
            </select>
            <input name="startedAt" aria-label="Hours start" placeholder="2026-12-12T16:00:00Z" className="w-full rounded-md border px-3 py-3" />
            <input name="endedAt" aria-label="Hours end" placeholder="2026-12-12T20:00:00Z" className="w-full rounded-md border px-3 py-3" />
            <button type="submit" className="rounded-md border px-4 py-3 text-sm">Record working hours</button>
          </form>
          <ul className="space-y-2 text-sm">
            {data.attendance.map((item) => (
              <li key={item.id}>{item.entries} entries · {item.recordedAt}{item.reversesEventId ? ` · corrects ${item.reversesEventId}` : ''}</li>
            ))}
            {data.checklists.map((item) => (
              <li key={item.id}>{item.kind} checklist · {item.serviceDate}</li>
            ))}
            {data.incidents.map((item) => (
              <li key={item.id}>{item.state} incident · {item.summary}</li>
            ))}
            {data.workingHours.map((item) => (
              <li key={item.id}>{item.activity} · {item.startedAt} to {item.endedAt} · {item.reviewState}</li>
            ))}
          </ul>
        </section>
      )}

      {view === 'Reports' && data && (
        <section className="mt-6 space-y-3">
          <h2 className="text-lg font-medium">Reports</h2>
          <p className="text-sm leading-6">
            {data.assignments.length} assignments · {data.attendance.reduce((sum, item) => sum + item.entries, 0)} entries · {data.workingHours.length} working-hour records
          </p>
          <p className="text-sm leading-6">
            Gap {data.coverage.gapHours}h · Conflicts {data.conflicts.length}
          </p>
          <p className="text-sm leading-6">
            Approved working hours this month:{' '}
            {approvedHoursReport(data.workingHours, `${monthAnchor.slice(0, 7)}-01`, `${monthAnchor.slice(0, 7)}-31`).reduce(
              (sum, item) => sum + item.hours,
              0
            )}
            h. Scheduled assignment hours are not included.
          </p>
          <button
            type="button"
            className="rounded-md border px-4 py-3 text-sm"
            onClick={() => {
              const lines = ['id,person,start,end,state,revision']
              for (const item of data.assignments) {
                lines.push([item.id, item.clerkUserId, item.startsAt, item.endsAt, item.state, item.revision].join(','))
              }
              const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
              const url = URL.createObjectURL(blob)
              const link = document.createElement('a')
              link.href = url
              link.download = 'schedule.csv'
              link.click()
              URL.revokeObjectURL(url)
              setMessage('Schedule CSV downloaded.')
            }}
          >
            Download schedule CSV
          </button>
          {coordinator && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                void submit(
                  {
                    action: 'publish-report',
                    startsOn: String(form.get('startsOn') || ''),
                    endsOn: String(form.get('endsOn') || ''),
                  },
                  'Approved report snapshot saved.'
                )
              }}
            >
              <h3 className="text-base font-medium">Approve a client snapshot</h3>
              <input name="startsOn" aria-label="Report start" defaultValue="2026-12-01" className="w-full rounded-md border px-3 py-3" />
              <input name="endsOn" aria-label="Report end" defaultValue="2026-12-31" className="w-full rounded-md border px-3 py-3" />
              <button type="submit" className="rounded-md border px-4 py-3 text-sm">Publish snapshot</button>
            </form>
          )}
          {coordinator && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                void submit(
                  {
                    action: 'issue-report-link',
                    audience: String(form.get('audience') || 'client'),
                    startsOn: String(form.get('startsOn') || ''),
                    endsOn: String(form.get('endsOn') || ''),
                    expiresAt: String(form.get('expiresAt') || ''),
                    includeHours: form.get('includeHours') === 'on',
                  },
                  'Report link issued.'
                ).then((payload) => {
                  if (payload?.accessPath) setIssuedPath(String(payload.accessPath))
                })
              }}
            >
              <h3 className="text-base font-medium">Issue a client link</h3>
              <input name="audience" aria-label="Report audience" defaultValue="client" className="w-full rounded-md border px-3 py-3" />
              <input name="startsOn" aria-label="Link start" defaultValue="2026-12-01" className="w-full rounded-md border px-3 py-3" />
              <input name="endsOn" aria-label="Link end" defaultValue="2026-12-31" className="w-full rounded-md border px-3 py-3" />
              <input name="expiresAt" aria-label="Link expiry" defaultValue="2026-12-31T23:00:00Z" className="w-full rounded-md border px-3 py-3" />
              <label className="flex items-center gap-2 text-sm">
                <input name="includeHours" type="checkbox" />
                Include approved hours
              </label>
              <button type="submit" className="rounded-md border px-4 py-3 text-sm">Issue link</button>
            </form>
          )}
          {issuedPath && (
            <p className="break-all text-sm leading-6">Link issued once: {issuedPath}</p>
          )}
          {coordinator && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                void submit(
                  { action: 'revoke-report-link', grantId: String(form.get('grantId') || '') },
                  'Report link revoked.'
                )
              }}
            >
              <h3 className="text-base font-medium">Revoke a client link</h3>
              <input name="grantId" aria-label="Grant id" className="w-full rounded-md border px-3 py-3" />
              <button type="submit" className="rounded-md border px-4 py-3 text-sm">Revoke link</button>
            </form>
          )}
        </section>
      )}

      <footer className="mt-8 text-xs text-neutral-500">
        {OPS_BUILD.version} · {commit} · {environment} · schema {OPS_BUILD.schema}
      </footer>
    </main>
  )
}
