import {
  refusesShorterAcceptedEnd,
  approvedHoursReport,
  currentFellow,
  netAttendance,
  weeklyReport,
  assessInstitution,
  backupStaff,
  conflictIds,
  coverageHours,
  coverageSweep,
  deriveActions,
  effectiveAvailability,
  planImport,
  withActiveIdentities,
} from '../../lib/ops/schedule'
import { authorizeMutation, canEditOwnAvailability, canEditInstitutionalSchedule } from '../../lib/ops/access'

const rules = [
  { weekday: 6, onDate: null, startsAt: '11:00', endsAt: '18:00', state: 'confirmed' as const },
  { weekday: 1, onDate: null, startsAt: '11:00', endsAt: '18:00', state: 'confirmed' as const },
  { weekday: null, onDate: '2026-12-20', startsAt: null, endsAt: null, state: 'tentative' as const },
  { weekday: null, onDate: '2026-01-03', startsAt: null, endsAt: null, state: 'unknown' as const },
]

test('covers the availability patterns used by the coordinator workspace', () => {
  expect(effectiveAvailability('2026-12-12', rules, [])).toBe('confirmed')
  expect(effectiveAvailability('2026-12-14', rules, [])).toBe('confirmed')
  expect(effectiveAvailability('2026-12-20', rules, [])).toBe('tentative')
  expect(effectiveAvailability('2026-01-03', rules, [])).toBe('unknown')
  expect(effectiveAvailability('2026-12-15', rules, [])).toBe('unknown')
  expect(
    effectiveAvailability('2026-12-12', rules, [
      { startsOn: '2026-12-12', endsOn: '2026-12-13', state: 'unavailable' },
    ])
  ).toBe('unavailable')
  expect(
    effectiveAvailability('2026-12-25', rules, [], [{ startsOn: '2026-12-24', endsOn: '2026-12-26' }])
  ).toBe('unavailable')
  expect(effectiveAvailability('2026-01-06', rules, [])).toBe('unknown')
  expect(effectiveAvailability('2026-01-10', rules, [])).toBe('confirmed')
})

test('refuses a shorter end on an accepted, approved, or published shift', () => {
  expect(refusesShorterAcceptedEnd('accepted', '2026-12-12T21:00:00Z', '2026-12-12T20:00:00Z')).toBe(true)
  expect(refusesShorterAcceptedEnd('approved', '2026-12-12T21:00:00Z', '2026-12-12T20:00:00Z')).toBe(true)
  expect(refusesShorterAcceptedEnd('published', '2026-12-12T21:00:00Z', '2026-12-12T20:00:00Z')).toBe(true)
  expect(refusesShorterAcceptedEnd('proposed', '2026-12-12T21:00:00Z', '2026-12-12T20:00:00Z')).toBe(false)
  expect(refusesShorterAcceptedEnd('published', '2026-12-12T21:00:00Z', '2026-12-12T22:00:00Z')).toBe(false)
})

test('flags a personal overlap and keeps concurrent staff distinct', () => {
  const concurrent = [
    {
      id: 'a',
      clerkUserId: 'fellow-a',
      startsAt: '2026-12-11T16:00:00Z',
      endsAt: '2026-12-11T20:00:00Z',
      state: 'accepted' as const,
      revision: 1,
    },
    {
      id: 'b',
      clerkUserId: 'fellow-b',
      startsAt: '2026-12-11T18:00:00Z',
      endsAt: '2026-12-11T23:00:00Z',
      state: 'accepted' as const,
      revision: 1,
    },
  ]
  expect(conflictIds(concurrent)).toEqual([])
  expect(concurrent[0].endsAt).toBe('2026-12-11T20:00:00Z')
  const personal = [
    concurrent[0],
    {
      id: 'a2',
      clerkUserId: 'fellow-a',
      startsAt: '2026-12-11T19:00:00Z',
      endsAt: '2026-12-11T22:00:00Z',
      state: 'accepted' as const,
      revision: 1,
    },
  ]
  expect(conflictIds(personal)).toEqual(['a', 'a2'])
  const touching = [
    concurrent[0],
    {
      id: 'a3',
      clerkUserId: 'fellow-a',
      startsAt: '2026-12-11T20:00:00Z',
      endsAt: '2026-12-11T23:00:00Z',
      state: 'accepted' as const,
      revision: 1,
    },
  ]
  expect(conflictIds(touching)).toEqual([])
  const proposed = coverageHours(
    [
      {
        id: 'p',
        clerkUserId: 'fellow-a',
        startsAt: '2026-12-12T16:00:00Z',
        endsAt: '2026-12-12T20:00:00Z',
        state: 'proposed',
        revision: 1,
      },
    ],
    14
  )
  expect(proposed.proposedHours).toBe(4)
  expect(proposed.scheduledHours).toBe(4)
  expect(proposed.acceptedHours).toBe(0)
})

test('covers one shared area across a New York exhibition day', () => {
  const day = {
    serviceDate: '2026-12-11',
    opensAt: '11:00',
    closesAt: '18:00',
    timeZone: 'America/New_York',
    requiredStaff: 1,
  }
  const accepted = [
    {
      id: 'a',
      clerkUserId: 'fellow-a',
      startsAt: '2026-12-11T16:00:00Z',
      endsAt: '2026-12-11T20:00:00Z',
      state: 'accepted' as const,
      revision: 1,
    },
    {
      id: 'b',
      clerkUserId: 'fellow-b',
      startsAt: '2026-12-11T20:00:00Z',
      endsAt: '2026-12-11T23:00:00Z',
      state: 'accepted' as const,
      revision: 1,
    },
  ]
  const covered = coverageSweep({ ...day, assignments: accepted })
  expect(covered.requiredHours).toBe(7)
  expect(covered.coveredHours).toBe(7)
  expect(covered.uncoveredHours).toBe(0)
  expect(covered.gaps).toEqual([])
  expect(conflictIds(accepted)).toEqual([])
  const withBackup = coverageSweep({
    ...day,
    assignments: [
      ...accepted,
      {
        id: 'c',
        clerkUserId: 'fellow-c',
        startsAt: '2026-12-11T16:00:00Z',
        endsAt: '2026-12-11T23:00:00Z',
        state: 'available' as const,
        revision: 1,
      },
    ],
  })
  expect(withBackup.coveredHours).toBe(covered.coveredHours)
  expect(withBackup.scheduledHours).toBe(covered.scheduledHours)
  const short = coverageSweep({
    ...day,
    assignments: [
      accepted[0],
      { ...accepted[1], startsAt: '2026-12-11T16:00:00Z', endsAt: '2026-12-11T20:00:00Z' },
    ],
  })
  expect(short.coveredHours).toBe(4)
  expect(short.uncoveredHours).toBe(3)
  expect(short.gaps).toEqual([{ startsAt: '2026-12-11T20:00:00Z', endsAt: '2026-12-11T23:00:00Z' }])
})

test('keeps historical staffing and does not double a shared coverage area', () => {
  const rooms = [
    { id: 'room-1', coverageAreaId: 'area-1', requiredStaff: 4 },
    { id: 'room-2', coverageAreaId: 'area-1', requiredStaff: 4 },
  ]
  const operatingDays = [
    { roomId: 'room-1', serviceDate: '2026-12-11', opensAt: '11:00', closesAt: '18:00' },
    { roomId: 'room-2', serviceDate: '2026-12-11', opensAt: '11:00', closesAt: '18:00' },
    { roomId: 'room-1', serviceDate: '2026-12-20', opensAt: '11:00', closesAt: '18:00' },
    { roomId: 'room-2', serviceDate: '2026-12-20', opensAt: '11:00', closesAt: '18:00' },
  ]
  const requirements = [
    { coverageAreaId: 'area-1', effectiveOn: '2026-01-01', requiredStaff: 1, opensAt: '11:00', closesAt: '18:00' },
    { coverageAreaId: 'area-1', effectiveOn: '2026-12-20', requiredStaff: 2, opensAt: '11:00', closesAt: '18:00' },
  ]
  const report = assessInstitution({
    rooms,
    operatingDays,
    requirements,
    assignments: [
      {
        id: 'a',
        clerkUserId: 'fellow-a',
        roomId: 'room-1',
        startsAt: '2026-12-11T16:00:00Z',
        endsAt: '2026-12-11T23:00:00Z',
        state: 'accepted',
        revision: 1,
      },
    ],
    submissions: [
      {
        clerkUserId: 'fellow-c',
        rules: [{ weekday: null, onDate: '2026-12-12', startsAt: '11:00', endsAt: '18:00', state: 'confirmed' as const }],
        exceptions: [],
      },
    ],
  })
  const exhibition = report.serviceDays.find((day) => day.serviceDate === '2026-12-11')
  const eventDay = report.serviceDays.find((day) => day.serviceDate === '2026-12-20')
  expect(exhibition?.requiredHours).toBe(7)
  expect(exhibition?.coveredHours).toBe(7)
  expect(eventDay?.requiredHours).toBe(14)
  expect(report.requiredHours).toBe(21)
  expect(
    backupStaff({
      serviceDate: '2026-12-11',
      submissions: [
        {
          clerkUserId: 'fellow-c',
          rules: [{ weekday: null, onDate: '2026-12-12', startsAt: null, endsAt: null, state: 'confirmed' }],
          exceptions: [],
        },
      ],
      assignments: [],
    })
  ).toEqual([])
})

test('keeps independently staffed rooms separate from a shared coverage area', () => {
  const rooms = [
    { id: 'room-1', requiredStaff: 1 },
    { id: 'room-2', requiredStaff: 1 },
  ]
  const operatingDays = rooms.flatMap((room) => [
    { roomId: room.id, serviceDate: '2026-12-11', opensAt: '11:00', closesAt: '18:00' },
  ])
  const fullDay = {
    startsAt: '2026-12-11T16:00:00Z',
    endsAt: '2026-12-11T23:00:00Z',
    state: 'accepted' as const,
    revision: 1,
  }
  const oneRoom = assessInstitution({
    rooms,
    operatingDays,
    assignments: [{ ...fullDay, id: 'room-1-a', clerkUserId: 'fellow-a', roomId: 'room-1' }],
  })
  expect(oneRoom.requiredHours).toBe(14)
  expect(oneRoom.coveredHours).toBe(7)
  expect(oneRoom.uncoveredHours).toBe(7)
  const roomTwo = oneRoom.serviceDays.find((day) => day.coverageAreaId === 'room-2')
  expect(roomTwo?.coveredHours).toBe(0)
  expect(roomTwo?.uncoveredHours).toBe(7)

  const excess = assessInstitution({
    rooms,
    operatingDays,
    assignments: [
      { ...fullDay, id: 'room-1-a', clerkUserId: 'fellow-a', roomId: 'room-1' },
      { ...fullDay, id: 'room-1-b', clerkUserId: 'fellow-b', roomId: 'room-1' },
    ],
  })
  expect(excess.coveredHours).toBe(7)
  expect(excess.serviceDays.find((day) => day.coverageAreaId === 'room-2')?.coveredHours).toBe(0)

  const doubled = [
    { ...fullDay, id: 'room-1-a', clerkUserId: 'fellow-a', roomId: 'room-1' },
    { ...fullDay, id: 'room-2-a', clerkUserId: 'fellow-a', roomId: 'room-2' },
  ]
  expect(conflictIds(doubled).sort()).toEqual(['room-1-a', 'room-2-a'])

  const handoff = assessInstitution({
    rooms: [{ id: 'room-1', requiredStaff: 1 }],
    operatingDays: [{ roomId: 'room-1', serviceDate: '2026-12-11', opensAt: '11:00', closesAt: '18:00' }],
    assignments: [
      {
        id: 'am',
        clerkUserId: 'fellow-a',
        roomId: 'room-1',
        startsAt: '2026-12-11T16:00:00Z',
        endsAt: '2026-12-11T20:00:00Z',
        state: 'accepted',
        revision: 1,
      },
      {
        id: 'pm',
        clerkUserId: 'fellow-b',
        roomId: 'room-1',
        startsAt: '2026-12-11T20:00:00Z',
        endsAt: '2026-12-11T23:00:00Z',
        state: 'accepted',
        revision: 1,
      },
    ],
  })
  expect(handoff.coveredHours).toBe(7)
  expect(conflictIds([
    {
      id: 'am',
      clerkUserId: 'fellow-a',
      startsAt: '2026-12-11T16:00:00Z',
      endsAt: '2026-12-11T20:00:00Z',
      state: 'accepted',
      revision: 1,
    },
    {
      id: 'pm',
      clerkUserId: 'fellow-b',
      startsAt: '2026-12-11T20:00:00Z',
      endsAt: '2026-12-11T23:00:00Z',
      state: 'accepted',
      revision: 1,
    },
  ])).toEqual([])

  const ignored = assessInstitution({
    rooms: [{ id: 'room-1', requiredStaff: 2 }],
    operatingDays: [{ roomId: 'room-1', serviceDate: '2026-12-11', opensAt: '11:00', closesAt: '18:00' }],
    assignments: [
      { ...fullDay, id: 'kept', clerkUserId: 'fellow-a', roomId: 'room-1' },
      { ...fullDay, id: 'backup', clerkUserId: 'fellow-c', roomId: 'room-1', state: 'available' },
      { ...fullDay, id: 'proposed', clerkUserId: 'fellow-d', roomId: 'room-1', state: 'proposed' },
      { ...fullDay, id: 'cancelled', clerkUserId: 'fellow-e', roomId: 'room-1', state: 'cancelled' },
      { ...fullDay, id: 'declined', clerkUserId: 'fellow-f', roomId: 'room-1', state: 'declined' },
      { ...fullDay, id: 'replaced', clerkUserId: 'fellow-g', roomId: 'room-1', state: 'replaced' },
    ],
  })
  expect(ignored.requiredHours).toBe(14)
  expect(ignored.coveredHours).toBe(7)
  expect(ignored.uncoveredHours).toBe(7)
})

test('measures New York daylight-saving windows in elapsed time', () => {
  const window = { opensAt: '00:00', closesAt: '07:00', timeZone: 'America/New_York', requiredStaff: 1, assignments: [] }
  expect(coverageSweep({ ...window, serviceDate: '2026-03-08' }).requiredHours).toBe(6)
  expect(coverageSweep({ ...window, serviceDate: '2026-11-01' }).requiredHours).toBe(8)
  expect(coverageSweep({ ...window, serviceDate: '2026-06-15' }).requiredHours).toBe(7)
})

test('exports approved working hours without scheduled assignment hours', () => {
  const report = approvedHoursReport(
    [
      {
        clerkUserId: 'fellow-a',
        activity: 'opening',
        startedAt: '2026-12-12T16:00:00Z',
        endedAt: '2026-12-12T20:00:00Z',
        reviewState: 'approved',
      },
      {
        clerkUserId: 'fellow-a',
        activity: 'shift',
        startedAt: '2026-12-12T20:00:00Z',
        endedAt: '2026-12-12T22:00:00Z',
        reviewState: 'submitted',
      },
      {
        clerkUserId: 'fellow-b',
        activity: 'technical',
        startedAt: '2026-11-30T16:00:00Z',
        endedAt: '2026-11-30T20:00:00Z',
        reviewState: 'approved',
      },
    ],
    '2026-12-01',
    '2026-12-31'
  )
  expect(report).toEqual([{ person: 'fellow-a', hours: 4, records: 1 }])
  const syntheticRate = 12.5
  expect(report[0].hours * syntheticRate).toBe(50)
})

test('keeps attendance, coverage, and approved hours in one weekly report', () => {
  const fellow = currentFellow(
    [
      { kind: 'confirmed', label: 'fellow-a', startsAt: '2026-12-11T16:00:00Z', endsAt: '2026-12-11T20:00:00Z' },
      { kind: 'backup', label: 'fellow-c', startsAt: '2026-12-11T16:00:00Z', endsAt: '2026-12-11T23:00:00Z' },
    ],
    '2026-12-11T18:00:00Z'
  )
  expect(fellow?.label).toBe('fellow-a')
  expect(
    netAttendance([
      { id: 'count', entries: 12, reversesEventId: null },
      { id: 'retry', entries: 12, reversesEventId: null },
      { id: 'reversal', entries: 12, reversesEventId: 'count' },
    ])
  ).toBe(12)
  const report = weeklyReport({
    days: [
      { serviceDate: '2026-12-11', missingCount: false, uncoveredHours: 0, handoff: { at: '2026-12-11T20:00:00Z' } },
      { serviceDate: '2026-12-12', missingCount: true, uncoveredHours: 3, handoff: null },
    ],
    attendance: [
      { id: 'count', roomId: 'room-1', recordedAt: '2026-12-11T18:00:00Z', entries: 12, reversesEventId: null },
      { id: 'reversal', roomId: 'room-1', recordedAt: '2026-12-11T19:00:00Z', entries: 12, reversesEventId: 'count' },
    ],
    incidents: [{ id: 'maint', summary: 'Projector lamp', state: 'open' }, { id: 'done', summary: 'Closed', state: 'resolved' }],
    approved: [{ person: 'fellow-a', hours: 4, records: 1 }],
  })
  expect(report.days[0].entries).toBe(0)
  expect(report.days[1].missingCount).toBe(true)
  expect(report.days[1].uncoveredHours).toBe(3)
  expect(report.maintenance).toEqual([{ id: 'maint', summary: 'Projector lamp' }])
  expect((report.approvedHours[0] as { hours: number }).hours).toBe(4)
})

test('derives one action per unresolved condition and plans an idempotent import', () => {
  const actions = deriveActions({
    expectedPeople: 4,
    submittedPeople: 2,
    uncoveredDates: ['2026-12-10'],
    assignments: [
      {
        id: 'p',
        clerkUserId: 'ada',
        startsAt: '2026-12-10T16:00:00Z',
        endsAt: '2026-12-10T20:00:00Z',
        state: 'proposed',
        revision: 1,
      },
      {
        id: 'c',
        clerkUserId: 'bea',
        startsAt: '2026-12-11T16:00:00Z',
        endsAt: '2026-12-11T20:00:00Z',
        state: 'accepted',
        revision: 2,
      },
    ],
  })
  expect(actions.map((item) => item.key)).toEqual(['availability-missing', 'unconfirmed', 'gaps', 'approvals'])
  const first = planImport(['kept'], [
    { sourceKey: 'kept', identity: 'ada' },
    { sourceKey: 'new', identity: 'bea' },
    { sourceKey: 'new', identity: 'bea' },
    { sourceKey: 'loose', identity: null },
  ])
  expect(first).toEqual({ insert: ['new'], duplicate: ['kept', 'new'], unresolved: ['loose'] })
  const active = planImport(
    ['kept'],
    withActiveIdentities(['bea'], [
      { sourceKey: 'kept', identity: 'bea' },
      { sourceKey: 'new', identity: 'bea' },
      { sourceKey: 'loose', identity: 'missing' },
    ])
  )
  expect(active).toEqual({ insert: ['new'], duplicate: ['kept'], unresolved: ['loose'] })
  expect(canEditInstitutionalSchedule('coordinator')).toBe(true)
  expect(canEditInstitutionalSchedule('fellow')).toBe(false)
  expect(canEditOwnAvailability('fellow')).toBe(true)
  expect(canEditOwnAvailability('reviewer')).toBe(false)
  expect(authorizeMutation('fellow', 'edit-availability', 'fellow-one', 'fellow-one')).toBe(true)
  expect(authorizeMutation('fellow', 'edit-availability', 'fellow-one', 'fellow-two')).toBe(false)
  expect(authorizeMutation('fellow', 'edit-schedule', 'fellow-one', 'fellow-one')).toBe(false)
  expect(authorizeMutation('reviewer', 'read', 'reviewer-one', 'reviewer-one')).toBe(true)
  expect(authorizeMutation('reviewer', 'publish', 'reviewer-one', 'fellow-one')).toBe(false)
  expect(authorizeMutation(null, 'read', 'anon', 'anon')).toBe(false)
})
