import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { writeFileSync } from 'fs'
import { AccessNotice, HoursReview } from '../../components/ops/HoursReview'
import { TodayBoard } from '../../components/ops/TodayBoard'
import { assessInstitution } from '../../lib/ops/schedule-core.mjs'

const report = assessInstitution({
  rooms: [
    { id: 'room-1', coverageAreaId: 'area-1', requiredStaff: 1, name: 'Gallery north' },
    { id: 'room-2', coverageAreaId: 'area-1', requiredStaff: 1, name: 'Gallery south' },
  ],
  operatingDays: [
    { roomId: 'room-1', serviceDate: '2026-12-11', opensAt: '11:00', closesAt: '18:00' },
    { roomId: 'room-2', serviceDate: '2026-12-11', opensAt: '11:00', closesAt: '18:00' },
  ],
  requirements: [
    { coverageAreaId: 'area-1', effectiveOn: '2026-01-01', requiredStaff: 1, opensAt: '11:00', closesAt: '18:00' },
  ],
  assignments: [
    {
      id: 'a',
      clerkUserId: 'fellow-a',
      staffId: 'fellow-a',
      staffLabel: 'fellow-a',
      roomId: 'room-1',
      startsAt: '2026-12-11T16:00:00Z',
      endsAt: '2026-12-11T20:00:00Z',
      state: 'accepted',
      revision: 1,
    },
    {
      id: 'b',
      clerkUserId: 'fellow-b',
      staffId: 'fellow-b',
      staffLabel: 'fellow-b',
      roomId: 'room-2',
      startsAt: '2026-12-11T20:00:00Z',
      endsAt: '2026-12-11T23:00:00Z',
      state: 'accepted',
      revision: 1,
    },
  ],
  submissions: [
    {
      clerkUserId: 'fellow-c',
      rules: [{ weekday: 5, onDate: null, startsAt: '11:00', endsAt: '18:00', state: 'confirmed' }],
      exceptions: [],
    },
  ],
})

const day = {
  ...report.serviceDays[0],
  attendanceOutstanding: [
    { roomId: 'room-1', name: 'Gallery north', reason: 'Attendance count unknown' },
    { roomId: 'room-1', name: 'Gallery north', reason: 'opening report missing' },
  ],
}

const body = renderToStaticMarkup(
  createElement('div', null,
    createElement('p', { className: 'text-sm' }, 'dminti institutional operations'),
    createElement(TodayBoard, {
      day,
      todayDate: '2026-12-11',
      onDate: () => undefined,
      nowIso: '2026-12-11T18:00:00Z',
      openingRecorded: false,
      maintenance: [{ id: 'maint', summary: 'Projector lamp' }],
      attendanceCount: null,
    }),
    createElement('p', { className: 'text-sm' }, 'Measured zero'),
    createElement(TodayBoard, {
      day,
      todayDate: '2026-12-11',
      onDate: () => undefined,
      nowIso: '2026-12-11T18:00:00Z',
      openingRecorded: true,
      maintenance: [],
      attendanceCount: 0,
    }),
    createElement(HoursReview, {
      records: [
        {
          id: 'hours-approved',
          clerkUserId: 'fellow-a',
          activity: 'opening',
          startedAt: '2026-12-11T16:00:00Z',
          endedAt: '2026-12-11T20:00:00Z',
          reviewState: 'approved',
        },
        {
          id: 'hours-submitted',
          clerkUserId: 'fellow-a',
          activity: 'break',
          startedAt: '2026-12-11T20:00:00Z',
          endedAt: '2026-12-11T21:00:00Z',
          reviewState: 'submitted',
        },
      ],
      coordinator: true,
      onApprove: () => undefined,
    }),
    createElement(AccessNotice, { kind: 'denied', message: 'Request denied' })
  )
)
const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=390" />
  <title>Today</title>
  <style>
    body { margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; color: #171717; }
    .mt-6 { margin-top: 1.5rem; } .mt-2 { margin-top: 0.5rem; } .space-y-4 > * + * { margin-top: 1rem; } .space-y-3 > * + * { margin-top: 0.75rem; } .space-y-2 > * + * { margin-top: 0.5rem; }
    .text-lg { font-size: 1.125rem; } .text-base { font-size: 1rem; } .text-sm { font-size: 0.875rem; } .leading-6 { line-height: 1.5rem; }
    ul.list-none { list-style: none; margin: 0; padding-left: 0; }
    .font-medium { font-weight: 500; } .block { display: block; } .ml-2 { margin-left: 0.5rem; } .mt-1 { margin-top: 0.25rem; }
    .w-full { width: 100%; box-sizing: border-box; } .rounded-md { border-radius: 0.375rem; }
    .border { border: 1px solid #d4d4d4; } .border-yellow-300 { border-color: #fde047; } .bg-yellow-100 { background: #fef9c3; }
    .p-3 { padding: 0.75rem; } .px-3 { padding-left: 0.75rem; padding-right: 0.75rem; } .py-3 { padding-top: 0.75rem; padding-bottom: 0.75rem; }
    main { max-width: 960px; padding: 16px; }
  </style>
</head>
<body><main>${body}</main></body>
</html>
`
writeFileSync(new URL('./today-preview.html', import.meta.url), page)
console.log(JSON.stringify({
  requiredHours: day.requiredHours,
  coveredHours: day.coveredHours,
  uncoveredHours: day.uncoveredHours,
  handoff: day.handoff,
  backups: day.backups.map((item) => item.label),
}))
