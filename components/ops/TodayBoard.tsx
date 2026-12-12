import React from 'react'

export type ServiceDay = {
  serviceDate: string
  requiredHours: number
  coveredHours: number
  uncoveredHours: number
  gaps: { startsAt: string; endsAt: string }[]
  handoff: { at: string; fromId: string; toId: string; fromLabel?: string; toLabel?: string } | null
  backups: { staffId: string; label: string }[]
  blocks: { id: string; staffId: string; label: string; startsAt: string; endsAt: string; state: string; kind: string }[]
  attendanceOutstanding: { roomId: string; name: string; reason: string }[]
}

export function clock(iso: string) {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed)
}

export function stateLabel(state: string) {
  if (state === 'available' || state === 'backup') return 'Backup'
  if (state === 'proposed') return 'Proposed'
  if (state === 'accepted' || state === 'approved' || state === 'published' || state === 'completed') return 'Confirmed'
  return state
}

export function TodayBoard({
  day,
  todayDate,
  onDate,
  nowIso,
  openingRecorded = false,
  maintenance = [],
  attendanceCount = null,
}: {
  day: ServiceDay | null
  todayDate: string
  onDate: (value: string) => void
  nowIso?: string
  openingRecorded?: boolean
  maintenance?: { id: string; summary: string }[]
  attendanceCount?: number | null
}) {
  const current = day && nowIso
    ? day.blocks.find((block) => block.kind === 'confirmed' && block.startsAt <= nowIso && nowIso < block.endsAt)
    : null
  return (
    <section className="mt-6 space-y-4">
      <h2 className="text-lg font-medium">Today</h2>
      <label className="block text-sm">
        Day
        <input
          type="date"
          aria-label="Today"
          value={todayDate}
          className="mt-1 w-full rounded-md border px-3 py-3"
          onChange={(event) => onDate(event.target.value)}
        />
      </label>
      {!day && <p className="text-sm leading-6">No operating hours are saved for this day.</p>}
      {day && (
        <>
          <p className="text-sm leading-6">
            Current fellow {current ? current.label : 'none'}. Confirmed coverage {day.coveredHours}h of {day.requiredHours}h. Uncovered {day.uncoveredHours}h.
          </p>
          <p className="text-sm leading-6">Opening checklist {openingRecorded ? 'recorded' : 'missing'}.</p>
          <p className="text-sm leading-6">
            Attendance {attendanceCount == null ? 'unknown' : attendanceCount}.
          </p>
          <p className="text-sm leading-6">
            {day.handoff
              ? `Next handoff ${clock(day.handoff.at)} from ${day.handoff.fromLabel || day.handoff.fromId} to ${day.handoff.toLabel || day.handoff.toId}.`
              : 'No handoff is scheduled.'}
          </p>
          <ul className="list-none space-y-2 pl-0">
            {day.blocks.map((block) => (
              <li key={`${block.kind}-${block.id}`} className="rounded-md border border-yellow-300 bg-yellow-100 p-3 text-sm">
                <span className="font-medium">{block.label}</span>
                <span className="ml-2">{block.kind === 'backup' ? 'Backup' : stateLabel(block.state)}</span>
                <span className="mt-1 block">
                  {clock(block.startsAt)}–{clock(block.endsAt)}
                </span>
              </li>
            ))}
          </ul>
          <div>
            <h3 className="text-base font-medium">Uncovered intervals</h3>
            {day.gaps.length === 0 ? (
              <p className="text-sm leading-6">None.</p>
            ) : (
              <ul className="list-none pl-0 text-sm leading-6">
                {day.gaps.map((gap) => (
                  <li key={`${gap.startsAt}-${gap.endsAt}`}>
                    {clock(gap.startsAt)}–{clock(gap.endsAt)}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-base font-medium">Backup candidates</h3>
            {day.backups.length === 0 ? (
              <p className="text-sm leading-6">None.</p>
            ) : (
              <ul className="list-none pl-0 text-sm leading-6">
                {day.backups.map((person) => (
                  <li key={person.staffId}>{person.label} · Backup</li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-base font-medium">Maintenance and equipment</h3>
            {maintenance.length === 0 ? (
              <p className="text-sm leading-6">None.</p>
            ) : (
              <ul className="list-none pl-0 text-sm leading-6">
                {maintenance.map((item) => (
                  <li key={item.id}>{item.summary}</li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-base font-medium">Attendance reports</h3>
            {day.attendanceOutstanding.length === 0 ? (
              <p className="text-sm leading-6">Reports are recorded.</p>
            ) : (
              <ul className="list-none pl-0 text-sm leading-6">
                {day.attendanceOutstanding.map((item) => (
                  <li key={`${item.roomId}-${item.reason}`}>
                    {item.name}: {item.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  )
}
