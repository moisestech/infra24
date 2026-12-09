import {
  refusesShorterAcceptedEnd,
  conflictIds,
  coverageHours,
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

test('flags overlapping accepted assignments without shortening either one', () => {
  const assignments = [
    {
      id: 'a',
      clerkUserId: 'ada',
      startsAt: '2026-12-09T16:00:00Z',
      endsAt: '2026-12-09T23:00:00Z',
      state: 'accepted' as const,
      revision: 1,
    },
    {
      id: 'b',
      clerkUserId: 'bea',
      startsAt: '2026-12-09T20:00:00Z',
      endsAt: '2026-12-09T23:00:00Z',
      state: 'accepted' as const,
      revision: 1,
    },
  ]
  expect(conflictIds(assignments)).toEqual(['a', 'b'])
  expect(assignments[0].endsAt).toBe('2026-12-09T23:00:00Z')
  expect(coverageHours(assignments, 14).acceptedHours).toBe(10)
  expect(coverageHours(assignments, 14).gapHours).toBe(4)
  const proposed = coverageHours(
    [
      {
        id: 'p',
        clerkUserId: 'ada',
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
  expect(proposed.gapHours).toBe(14)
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
