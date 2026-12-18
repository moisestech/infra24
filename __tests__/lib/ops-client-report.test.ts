import { planHistoricalImport } from '../../lib/ops/schedule-core.mjs'
import {
  accessDecision,
  grantMatchesTenant,
  presentReport,
  projectClientReport,
  publicStaffName,
  reportCsv,
} from '../../lib/ops/client-report.mjs'
import { hashReportToken, mintReportToken, noteReportFailure, reportExchangeLimited, resetReportFailures } from '../../lib/ops/report-access.mjs'

const rooms = [
  { id: '44444444-4444-4444-8444-444444444444', name: 'Digital Room' },
  { id: '55555555-5555-4555-8555-555555555555', name: 'Gallery' },
]
const identities = ['fellow-one']

test('treats a repeated source key as a duplicate and does not invent a room or identity', () => {
  const plan = planHistoricalImport({
    provenance: 'local-historical.json',
    activeIdentities: identities,
    rooms,
    rows: [
      {
        kind: 'session',
        sourceKey: 'session-1',
        identity: 'fellow-one',
        room: 'Digital Room',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
      },
      {
        kind: 'session',
        sourceKey: 'session-1',
        identity: 'fellow-one',
        room: 'Digital Room',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
      },
      {
        kind: 'session',
        sourceKey: 'session-unknown-person',
        identity: 'fellow-missing',
        room: 'Digital Room',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
      },
      {
        kind: 'attendance',
        sourceKey: 'count-vault',
        lineage: 'count-vault',
        room: 'Vault',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
        status: 'final',
        basis: 'shift',
        entries: 2,
      },
    ],
  })
  expect(plan.duplicate).toEqual(['session-1'])
  expect(plan.unresolved).toEqual(['session-unknown-person'])
  expect(plan.exceptions.map((item) => item.code)).toEqual(['room'])
  expect(plan.exceptions[0].room).toBe('Vault')
  expect(plan.insert).toEqual(['session-1'])
  expect(JSON.stringify(plan)).not.toContain('fellow-missing')
  expect(plan.prepared[0].roomId).toBe(rooms[0].id)
})

test('replaces an interim tally with the final tally and keeps a missing count null', () => {
  const plan = planHistoricalImport({
    provenance: 'local-historical.json',
    activeIdentities: identities,
    rooms,
    rows: [
      {
        kind: 'attendance',
        sourceKey: 'count-interim',
        lineage: 'count-digital',
        room: 'Digital Room',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
        status: 'interim',
        basis: 'shift',
        entries: 4,
      },
      {
        kind: 'attendance',
        sourceKey: 'count-final',
        lineage: 'count-digital',
        room: 'Digital Room',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
        status: 'final',
        basis: 'shift',
        entries: 3,
      },
      {
        kind: 'attendance',
        sourceKey: 'count-gallery',
        lineage: 'count-gallery',
        room: 'Gallery',
        startsAt: '2026-11-02T16:00:00Z',
        endsAt: '2026-11-02T20:00:00Z',
        status: 'final',
        basis: 'unknown',
        entries: null,
      },
      {
        kind: 'hours',
        sourceKey: 'hours-1',
        identity: 'fellow-one',
        activity: 'shift',
        startedAt: '2026-12-18T16:10:00Z',
        endedAt: '2026-12-18T19:40:00Z',
      },
    ],
  })
  expect(plan.totals.publishedEntries).toBe(3)
  expect(plan.totals.missingCounts).toBe(1)
  expect(plan.totals.actualHours).toBeCloseTo(3.5)
  expect(plan.prepared.find((row) => row.sourceKey === 'count-gallery')?.room).toBe('Gallery')
  expect(plan.prepared.find((row) => row.sourceKey === 'count-gallery')?.roomId).toBe(rooms[1].id)
})

test('keeps historical rooms, separates hour totals, and hides clerk ids', () => {
  const report = projectClientReport({
    startsOn: '2026-11-01',
    endsOn: '2026-12-31',
    includeHours: true,
    freshness: '2026-12-18T18:00:00Z',
    currentScope: ['Digital Room'],
    sessions: [
      {
        displayName: 'Synthetic Fellow',
        room: 'Digital Room',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
        actualStartsAt: '2026-12-18T16:10:00Z',
        actualEndsAt: '2026-12-18T19:40:00Z',
        state: 'completed',
      },
      {
        displayName: 'Synthetic Fellow',
        room: 'Gallery',
        startsAt: '2026-11-02T16:00:00Z',
        endsAt: '2026-11-02T18:00:00Z',
        state: 'completed',
      },
    ],
    attendance: [
      {
        sourceKey: 'count-interim',
        lineage: 'count-digital',
        room: 'Digital Room',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
        status: 'interim',
        basis: 'shift',
        entries: 4,
      },
      {
        sourceKey: 'count-final',
        lineage: 'count-digital',
        room: 'Digital Room',
        startsAt: '2026-12-18T16:00:00Z',
        endsAt: '2026-12-18T20:00:00Z',
        status: 'final',
        basis: 'shift',
        entries: 3,
      },
      {
        sourceKey: 'count-gallery',
        lineage: 'count-gallery',
        room: 'Gallery',
        startsAt: '2026-11-02T16:00:00Z',
        endsAt: '2026-11-02T20:00:00Z',
        status: 'final',
        basis: 'unknown',
        entries: null,
      },
    ],
    actualHours: [
      {
        displayName: 'Synthetic Fellow',
        activity: 'shift',
        startedAt: '2026-12-18T16:10:00Z',
        endedAt: '2026-12-18T19:40:00Z',
      },
    ],
    approvedHours: [
      {
        displayName: 'Synthetic Fellow',
        activity: 'shift',
        startedAt: '2026-12-18T16:00:00Z',
        endedAt: '2026-12-18T20:00:00Z',
        reviewState: 'approved',
      },
    ],
    gaps: [{ room: 'Digital Room', startsAt: '2026-12-19T16:00:00Z', endsAt: '2026-12-19T18:00:00Z' }],
  })
  expect(report.overview.publishedEntries).toBe(3)
  expect(report.overview.missingCounts).toBe(1)
  expect(report.overview.historicalRooms).toEqual(['Gallery'])
  expect(report.overview.scheduledHours).toBeCloseTo(6)
  expect(report.overview.actualHours).toBeCloseTo(3.5)
  expect(report.overview.approvedHours).toBeCloseTo(4)
  expect(report.attendance.find((row) => row.room === 'Gallery')?.entries).toBeNull()
  expect(report.attendance.find((row) => row.room === 'Gallery')?.flagged).toBe(true)
  const hidden = publicStaffName('user_secret', new Map([['user_secret', 'Synthetic Fellow']]))
  expect(hidden).toBe('Synthetic Fellow')
  expect(publicStaffName('user_secret')).toBe('Staff member')
  expect(JSON.stringify(report)).not.toContain('user_')
  const csv = reportCsv(report)
  expect(csv).toContain('attendance,2026-12-18,Digital Room')
  expect(csv).toContain(',3,shift,final,')
  expect(csv).not.toContain(',4,')
  const withheld = projectClientReport({ ...report, includeHours: false, startsOn: '2026-11-01', endsOn: '2026-12-31', sessions: [], attendance: [], actualHours: [], approvedHours: report.hours.approved.map((row) => ({ ...row, reviewState: 'approved' })) })
  expect(withheld.overview.approvedHours).toBeNull()
})

test('denies an expired, revoked, or wrong-tenant grant and rate-limits exchange failures', () => {
  const grant = {
    orgId: '11111111-1111-4111-8111-111111111111',
    expiresAt: '2026-12-31T23:00:00Z',
    revokedAt: null,
  }
  expect(accessDecision(grant, '2026-12-18T18:00:00Z')).toBe('ok')
  expect(accessDecision(grant, '2027-01-01T00:00:00Z')).toBe('expired')
  expect(accessDecision({ ...grant, revokedAt: '2026-12-20T00:00:00Z' }, '2026-12-18T18:00:00Z')).toBe('revoked')
  expect(accessDecision(null, '2026-12-18T18:00:00Z')).toBe('missing')
  expect(grantMatchesTenant(grant, grant.orgId)).toBe(true)
  expect(grantMatchesTenant(grant, '22222222-2222-4222-8222-222222222222')).toBe(false)
  const december = projectClientReport({
    startsOn: '2026-12-01',
    endsOn: '2026-12-31',
    sessions: [{ displayName: 'Synthetic Fellow', room: 'Digital Room', startsAt: '2026-12-18T16:00:00Z', endsAt: '2026-12-18T20:00:00Z' }],
  })
  const scoped = presentReport(december, { startsOn: '2026-12-01', endsOn: '2026-12-15', includeHours: false })
  expect(scoped?.sessions).toHaveLength(0)
  const kept = presentReport(december, { startsOn: '2026-12-01', endsOn: '2026-12-31', includeHours: false })
  expect(kept?.sessions).toHaveLength(1)
  const token = mintReportToken()
  expect(token).not.toBe(hashReportToken(token))
  expect(hashReportToken(token)).toHaveLength(64)
  resetReportFailures()
  for (let attempt = 0; attempt < 9; attempt += 1) noteReportFailure('visitor')
  expect(reportExchangeLimited('visitor')).toBe(false)
  noteReportFailure('visitor')
  expect(reportExchangeLimited('visitor')).toBe(true)
})
