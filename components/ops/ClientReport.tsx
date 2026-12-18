import { clock } from '@/components/ops/TodayBoard'

type Report = {
  freshness: string
  overview: {
    startsOn: string
    endsOn: string
    rooms: string[]
    historicalRooms: string[]
    publishedEntries: number
    missingCounts: number
    scheduledHours: number
    actualHours: number
    approvedHours: number | null
    gaps: number
    flagged: number
  }
  sessions: {
    displayName: string
    date: string
    room: string
    scheduledStart: string
    scheduledEnd: string
    actualStart: string | null
    actualEnd: string | null
  }[]
  attendance: {
    room: string
    date: string
    entries: number | null
    basis: string
    status: string
    latestKnown: boolean
    flagged: boolean
  }[]
  hours: {
    scheduledHours: number
    actualHours: number
    approvedHours: number | null
    actual: { displayName: string; activity: string; startedAt: string; endedAt: string; hours: number }[]
  }
  schedule: { displayName: string; date: string; room: string; scheduledStart: string; scheduledEnd: string; state: string }[]
}

function hours(value: number | null) {
  if (value == null) return 'Not included'
  return `${value}h`
}

function count(value: number | null) {
  if (value == null) return 'Unknown'
  return String(value)
}

export function ClientReport({ report }: { report: Report }) {
  return (
    <main className="mx-auto min-h-screen max-w-3xl overflow-x-hidden px-4 py-6">
      <p className="text-sm text-neutral-500">Client report</p>
      <h1 className="mt-1 text-2xl font-semibold">Overview</h1>
      <p className="mt-3 text-sm leading-6">
        {report.overview.startsOn} to {report.overview.endsOn}. Freshness {report.freshness || 'unrecorded'}.
      </p>
      <ul className="mt-4 space-y-2 text-sm leading-6">
        <li>Rooms {report.overview.rooms.join(', ') || 'none'}</li>
        <li>Historical rooms {report.overview.historicalRooms.join(', ') || 'none'}</li>
        <li>Reported entries {report.overview.publishedEntries}</li>
        <li>Missing counts {report.overview.missingCounts}</li>
        <li>Scheduled hours {hours(report.overview.scheduledHours)}</li>
        <li>Actual hours {hours(report.overview.actualHours)}</li>
        <li>Approved hours {hours(report.overview.approvedHours)}</li>
        <li>Coverage gaps {report.overview.gaps}</li>
        <li>Flagged rows {report.overview.flagged}</li>
      </ul>

      <h2 className="mt-8 text-xl font-semibold">Sessions</h2>
      <ul className="mt-3 space-y-3 text-sm leading-6">
        {report.sessions.map((row) => (
          <li key={`${row.date}-${row.room}-${row.scheduledStart}`} className="break-words">
            {row.displayName} · {row.room} · {row.date} · scheduled {clock(row.scheduledStart)}–{clock(row.scheduledEnd)}
            {row.actualStart ? ` · actual ${clock(row.actualStart)}–${clock(row.actualEnd || '')}` : ''}
          </li>
        ))}
        {report.sessions.length === 0 && <li>No sessions in this range.</li>}
      </ul>

      <h2 className="mt-8 text-xl font-semibold">Attendance</h2>
      <ul className="mt-3 space-y-3 text-sm leading-6">
        {report.attendance.map((row) => (
          <li key={`${row.room}-${row.date}-${row.status}`} className="break-words">
            {row.room} · {row.date || 'undated'} · {count(row.entries)} entries · {row.basis} · {row.status}
            {row.latestKnown ? ' · latest known' : ''}
            {row.flagged ? ' · unresolved' : ''}
          </li>
        ))}
        {report.attendance.length === 0 && <li>No attendance in this range.</li>}
      </ul>

      <h2 className="mt-8 text-xl font-semibold">Hours</h2>
      <p className="mt-3 text-sm leading-6">
        Scheduled {hours(report.hours.scheduledHours)}. Actual {hours(report.hours.actualHours)}. Approved {hours(report.hours.approvedHours)}.
        These totals are separate.
      </p>
      <ul className="mt-3 space-y-3 text-sm leading-6">
        {report.hours.actual.map((row) => (
          <li key={`${row.displayName}-${row.startedAt}`} className="break-words">
            {row.displayName} · {row.activity} · {clock(row.startedAt)}–{clock(row.endedAt)} · {row.hours}h actual
          </li>
        ))}
      </ul>

      <p className="mt-8 text-sm leading-6">
        <a className="underline" href="/reports/view/export">Download CSV</a>
      </p>

      <h2 className="mt-8 text-xl font-semibold">Schedule</h2>
      <ul className="mt-3 space-y-3 text-sm leading-6">
        {report.schedule.map((row) => (
          <li key={`${row.date}-${row.room}-${row.scheduledStart}`} className="break-words">
            {row.displayName} · {row.room} · {row.date} · {clock(row.scheduledStart)}–{clock(row.scheduledEnd)}
          </li>
        ))}
        {report.schedule.length === 0 && <li>No scheduled sessions in this range.</li>}
      </ul>
    </main>
  )
}
