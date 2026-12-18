import { hoursBetween, serviceDateOf } from './schedule-core.mjs'

/**
 * @param {any} value
 * @param {Map<any, any>} [labels]
 * @returns {string}
 */
export function publicStaffName(value, labels = new Map()) {
  const label = labels.get(value) || value
  if (!label || String(label).startsWith('user_')) return 'Staff member'
  return String(label)
}

function inRange(iso, startsOn, endsOn) {
  if (!iso) return false
  const day = serviceDateOf(iso)
  return Boolean(day) && day >= startsOn && day <= endsOn
}

function windowsOverlap(left, right) {
  if (!left.startsAt || !left.endsAt || !right.startsAt || !right.endsAt) return false
  return left.startsAt < right.endsAt && right.startsAt < left.endsAt
}

function publishAttendance(rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = row.lineage || row.sourceKey || row.room
    const list = groups.get(key) || []
    list.push(row)
    groups.set(key, list)
  }
  const published = []
  for (const list of groups.values()) {
    const finals = list.filter((row) => row.status === 'final')
    const pool = (finals.length ? finals : list)
      .slice()
      .sort((left, right) => String(left.sourceKey || '').localeCompare(String(right.sourceKey || '')))
    const chosen = pool[pool.length - 1]
    published.push({
      room: chosen.room,
      date: serviceDateOf(chosen.startsAt || chosen.recordedAt || ''),
      entries: chosen.entries == null ? null : chosen.entries,
      basis: chosen.basis || 'unknown',
      status: chosen.status || 'interim',
      latestKnown: chosen.status !== 'final',
      flagged: !chosen.basis || chosen.basis === 'unknown',
      startsAt: chosen.startsAt || null,
      endsAt: chosen.endsAt || null,
      lineage: chosen.lineage || chosen.sourceKey || '',
    })
  }
  return published
}

function flagOverlaps(rows) {
  return rows.map((row, index) => {
    const overlap = rows.some(
      (other, otherIndex) =>
        otherIndex !== index && other.room === row.room && other.lineage !== row.lineage && windowsOverlap(row, other)
    )
    return overlap ? { ...row, flagged: true, overlap: true } : row
  })
}

/**
 * Approved client projection. Clerk ids, source links, rates, and availability reasons are not accepted fields.
 * @param {{
 *   startsOn: string,
 *   endsOn: string,
 *   includeHours?: boolean,
 *   freshness?: string,
 *   currentScope?: any[],
 *   sessions?: any[],
 *   attendance?: any[],
 *   actualHours?: any[],
 *   approvedHours?: any[],
 *   gaps?: any[],
 * }} input
 * @returns {{
 *   freshness: string,
 *   overview: {
 *     startsOn: string,
 *     endsOn: string,
 *     freshness: string,
 *     rooms: any[],
 *     historicalRooms: any[],
 *     currentScope: any[],
 *     publishedEntries: number,
 *     missingCounts: number,
 *     scheduledHours: number,
 *     actualHours: number,
 *     approvedHours: number | null,
 *     gaps: number,
 *     flagged: number,
 *   },
 *   sessions: any[],
 *   attendance: any[],
 *   hours: {
 *     actual: any[],
 *     approved: any[],
 *     scheduledHours: number,
 *     actualHours: number,
 *     approvedHours: number | null,
 *   },
 *   schedule: any[],
 *   gaps: any[],
 * }}
 */
export function projectClientReport({
  startsOn,
  endsOn,
  includeHours = false,
  freshness = '',
  currentScope = [],
  sessions = [],
  attendance = [],
  actualHours = [],
  approvedHours = [],
  gaps = [],
}) {
  const sessionRows = (sessions || [])
    .filter((row) => inRange(row.startsAt, startsOn, endsOn))
    .map((row) => ({
      displayName: row.displayName || 'Staff member',
      date: serviceDateOf(row.startsAt),
      room: row.room,
      scheduledStart: row.startsAt,
      scheduledEnd: row.endsAt,
      actualStart: row.actualStartsAt || null,
      actualEnd: row.actualEndsAt || null,
      state: row.state || 'published',
    }))

  const attendanceRows = flagOverlaps(
    publishAttendance((attendance || []).filter((row) => inRange(row.startsAt || row.recordedAt, startsOn, endsOn)))
  )

  const actualRows = (actualHours || [])
    .filter((row) => inRange(row.startedAt, startsOn, endsOn))
    .map((row) => ({
      displayName: row.displayName || 'Staff member',
      activity: row.activity,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      hours: hoursBetween(row.startedAt, row.endedAt),
    }))

  const approvedRows = includeHours
    ? (approvedHours || [])
        .filter((row) => row.reviewState === 'approved' && inRange(row.startedAt, startsOn, endsOn))
        .map((row) => ({
          displayName: row.displayName || 'Staff member',
          activity: row.activity,
          startedAt: row.startedAt,
          endedAt: row.endedAt,
          hours: hoursBetween(row.startedAt, row.endedAt),
        }))
    : []

  const gapRows = (gaps || [])
    .filter((row) => inRange(row.startsAt, startsOn, endsOn))
    .map((row) => ({ room: row.room || '', startsAt: row.startsAt, endsAt: row.endsAt }))

  const rooms = [...new Set([...sessionRows.map((row) => row.room), ...attendanceRows.map((row) => row.room)].filter(Boolean))]
  const scope = new Set(currentScope || [])
  let publishedEntries = 0
  let missingCounts = 0
  for (const row of attendanceRows) {
    if (row.entries == null) missingCounts += 1
    else publishedEntries += row.entries
  }

  const scheduledHours = sessionRows.reduce((total, row) => total + hoursBetween(row.scheduledStart, row.scheduledEnd), 0)
  const actualTotal = actualRows.reduce((total, row) => total + row.hours, 0)
  const approvedTotal = approvedRows.reduce((total, row) => total + row.hours, 0)

  return {
    freshness,
    overview: {
      startsOn,
      endsOn,
      freshness,
      rooms,
      historicalRooms: rooms.filter((room) => scope.size > 0 && !scope.has(room)),
      currentScope: [...scope],
      publishedEntries,
      missingCounts,
      scheduledHours,
      actualHours: actualTotal,
      approvedHours: includeHours ? approvedTotal : null,
      gaps: gapRows.length,
      flagged: attendanceRows.filter((row) => row.flagged).length,
    },
    sessions: sessionRows,
    attendance: attendanceRows,
    hours: {
      actual: actualRows,
      approved: approvedRows,
      scheduledHours,
      actualHours: actualTotal,
      approvedHours: includeHours ? approvedTotal : null,
    },
    schedule: sessionRows.map((row) => ({
      displayName: row.displayName,
      date: row.date,
      room: row.room,
      scheduledStart: row.scheduledStart,
      scheduledEnd: row.scheduledEnd,
      state: row.state,
    })),
    gaps: gapRows,
  }
}

/**
 * @param {any} report
 * @returns {string}
 */
export function reportCsv(report) {
  const lines = ['section,date,room,display_name,scheduled_start,scheduled_end,actual_start,actual_end,entries,basis,status,hours']
  const cell = (value) => (value == null || value === '' ? '' : String(value).replace(/[,\n\r]/g, ' '))
  for (const row of report.sessions || []) {
    lines.push(
      ['session', row.date, row.room, row.displayName, row.scheduledStart, row.scheduledEnd, row.actualStart, row.actualEnd, '', '', '', ''].map(cell).join(',')
    )
  }
  for (const row of report.attendance || []) {
    lines.push(
      ['attendance', row.date, row.room, '', '', '', row.startsAt, row.endsAt, row.entries, row.basis, row.status, ''].map(cell).join(',')
    )
  }
  for (const row of report.hours?.actual || []) {
    lines.push(['actual-hours', serviceDateOf(row.startedAt), '', row.displayName, '', '', row.startedAt, row.endedAt, '', '', row.activity, row.hours].map(cell).join(','))
  }
  for (const row of report.hours?.approved || []) {
    lines.push(['approved-hours', serviceDateOf(row.startedAt), '', row.displayName, '', '', row.startedAt, row.endedAt, '', '', row.activity, row.hours].map(cell).join(','))
  }
  for (const row of report.schedule || []) {
    lines.push(['schedule', row.date, row.room, row.displayName, row.scheduledStart, row.scheduledEnd, '', '', '', '', row.state, ''].map(cell).join(','))
  }
  return lines.join('\n')
}

/**
 * @param {any} grant
 * @param {any} nowIso
 * @returns {'missing' | 'revoked' | 'expired' | 'ok'}
 */
export function accessDecision(grant, nowIso) {
  if (!grant) return 'missing'
  if (grant.revokedAt) return 'revoked'
  if (!grant.expiresAt || String(grant.expiresAt) <= String(nowIso)) return 'expired'
  return 'ok'
}

/**
 * @param {any} grant
 * @param {any} orgId
 * @returns {boolean}
 */
export function grantMatchesTenant(grant, orgId) {
  return Boolean(grant && grant.orgId && grant.orgId === orgId)
}

/**
 * @param {any} report
 * @param {any} grant
 * @returns {ReturnType<typeof projectClientReport> | null}
 */
export function presentReport(report, grant) {
  if (!report || !grant) return null
  const scoped = projectClientReport({
    startsOn: grant.startsOn,
    endsOn: grant.endsOn,
    includeHours: Boolean(grant.includeHours),
    freshness: report.freshness,
    currentScope: report.overview?.currentScope || [],
    sessions: (report.sessions || []).map((row) => ({
      displayName: row.displayName,
      room: row.room,
      startsAt: row.scheduledStart,
      endsAt: row.scheduledEnd,
      actualStartsAt: row.actualStart,
      actualEndsAt: row.actualEnd,
      state: row.state,
    })),
    attendance: report.attendance || [],
    actualHours: report.hours?.actual || [],
    approvedHours: (report.hours?.approved || []).map((row) => ({ ...row, reviewState: 'approved' })),
    gaps: report.gaps || [],
  })
  return scoped
}
