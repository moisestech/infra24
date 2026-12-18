const COVERING = new Set(['accepted', 'approved', 'published', 'completed'])
const LOCKED_HOURS = new Set(['accepted', 'approved', 'published'])
const RAW_APPROVED = new Set(['approved', 'published', 'completed'])

export function staffKey(item) {
  return String(item?.staffId || item?.staffIdentityId || item?.clerkUserId || '')
}

export function refusesShorterAcceptedEnd(state, currentEnd, nextEnd) {
  return LOCKED_HOURS.has(state) && String(nextEnd) < String(currentEnd)
}

export function serviceDateOf(iso, timeZone = 'America/New_York') {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed)
}

/**
 * @param {object[]} records
 * @param {string} startsOn
 * @param {string} endsOn
 * @param {string} [timeZone]
 */
export function approvedHoursReport(records, startsOn, endsOn, timeZone = 'America/New_York') {
  const people = new Map()
  for (const item of records || []) {
    if (item?.reviewState !== 'approved') continue
    const day = serviceDateOf(item.startedAt, timeZone)
    if (!day || day < startsOn || day > endsOn) continue
    const person = String(item.staffLabel || item.clerkUserId || item.staffId || '')
    if (!person) continue
    const current = people.get(person) || { person, hours: 0, records: 0 }
    current.hours += hoursBetween(item.startedAt, item.endedAt)
    current.records += 1
    people.set(person, current)
  }
  return [...people.values()].sort((left, right) => left.person.localeCompare(right.person))
}

export function currentFellow(blocks, nowIso) {
  const now = Date.parse(nowIso)
  if (!Number.isFinite(now)) return null
  return (
    (blocks || []).find(
      (block) => block.kind === 'confirmed' && Date.parse(block.startsAt) <= now && now < Date.parse(block.endsAt)
    ) || null
  )
}

export function netAttendance(events) {
  const reversed = new Set((events || []).map((event) => event.reversesEventId).filter(Boolean))
  return (events || []).reduce((total, event) => {
    if (event.reversesEventId || reversed.has(event.id)) return total
    return total + Math.max(0, Number(event.entries) || 0)
  }, 0)
}

/**
 * @param {{
 *   days?: object[],
 *   attendance?: object[],
 *   incidents?: object[],
 *   approved?: object[],
 * }} input
 */
export function weeklyReport({ days = [], attendance = [], incidents = [], approved = [] }) {
  return {
    days: days.map((day) => {
      const events = attendance.filter((event) => serviceDateOf(event.recordedAt) === day.serviceDate && (!day.roomId || event.roomId === day.roomId))
      return {
        serviceDate: day.serviceDate,
        entries: netAttendance(events),
        missingCount: Boolean(day.missingCount),
        uncoveredHours: day.uncoveredHours || 0,
        handoff: day.handoff || null,
      }
    }),
    maintenance: (incidents || []).filter((item) => item.state === 'open').map((item) => ({ id: item.id, summary: item.summary })),
    approvedHours: approved,
  }
}

export function hoursBetween(startsAt, endsAt) {
  const start = Date.parse(startsAt)
  const end = Date.parse(endsAt)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return (end - start) / 36e5
}

export function weekdayOf(date) {
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

export function dateInRange(date, startsOn, endsOn) {
  return date >= startsOn && date <= endsOn
}

export function effectiveAvailability(date, rules, exceptions, closures = []) {
  if (closures.some((closure) => dateInRange(date, closure.startsOn, closure.endsOn))) {
    return 'unavailable'
  }
  const exception = exceptions.find((item) => dateInRange(date, item.startsOn, item.endsOn))
  if (exception) return exception.state
  const specific = rules.find((rule) => rule.onDate === date)
  if (specific) return specific.state
  const weekday = rules.find((rule) => rule.weekday === weekdayOf(date) && !rule.onDate)
  if (weekday) return weekday.state
  return 'unknown'
}

export function overlapping(left, right) {
  return left.startsAt < right.endsAt && right.startsAt < left.endsAt
}

export function conflictIds(assignments) {
  const active = assignments.filter((item) => COVERING.has(item.state))
  const ids = new Set()
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const left = staffKey(active[i])
      const right = staffKey(active[j])
      if (left && left === right && overlapping(active[i], active[j])) {
        ids.add(active[i].id)
        ids.add(active[j].id)
      }
    }
  }
  return [...ids]
}

function stamp(ms) {
  return new Date(ms).toISOString().replace('.000Z', 'Z')
}

export function zonedInstant(serviceDate, time, timeZone = 'America/New_York') {
  const hhmm = String(time || '00:00').slice(0, 5)
  const asUtc = Date.parse(`${serviceDate}T${hhmm}:00Z`)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(asUtc))
  const read = (type) => Number(parts.find((part) => part.type === type)?.value)
  const zonedAsUtc = Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'), read('second'))
  return stamp(asUtc - (zonedAsUtc - asUtc))
}

function rawHours(assignments, states) {
  return assignments
    .filter((item) => states.has(item.state))
    .reduce((sum, item) => sum + hoursBetween(item.startsAt, item.endsAt), 0)
}

function addPresence(active, event) {
  const next = (active.get(event.key) || 0) + event.type
  if (next <= 0) active.delete(event.key)
  else active.set(event.key, next)
}

function sweepWindow(startMs, endMs, clipped, requiredStaff) {
  const events = []
  for (const item of clipped) {
    events.push({ t: item.start, type: 1, key: item.key })
    events.push({ t: item.end, type: -1, key: item.key })
  }
  events.sort((left, right) => left.t - right.t || left.type - right.type)
  const active = new Map()
  let index = 0
  while (index < events.length && events[index].t <= startMs) {
    addPresence(active, events[index])
    index += 1
  }
  let cursor = startMs
  let coveredMs = 0
  const gaps = []
  let gapFrom = null
  const note = (until) => {
    if (until <= cursor) return
    const people = active.size
    coveredMs += (until - cursor) * Math.min(people, requiredStaff)
    if (people < requiredStaff) {
      if (gapFrom == null) gapFrom = cursor
    } else if (gapFrom != null) {
      gaps.push({ startsAt: stamp(gapFrom), endsAt: stamp(cursor) })
      gapFrom = null
    }
    cursor = until
  }
  while (index < events.length && events[index].t < endMs) {
    note(events[index].t)
    const point = events[index].t
    while (index < events.length && events[index].t === point) {
      addPresence(active, events[index])
      index += 1
    }
  }
  note(endMs)
  if (gapFrom != null) gaps.push({ startsAt: stamp(gapFrom), endsAt: stamp(endMs) })
  return { coveredMs, gaps }
}

/**
 * @param {{
 *   serviceDate: string,
 *   opensAt: string,
 *   closesAt: string,
 *   timeZone?: string,
 *   requiredStaff?: number,
 *   assignments?: object[],
 * }} input
 */
export function coverageSweep({
  serviceDate,
  opensAt,
  closesAt,
  timeZone = 'America/New_York',
  requiredStaff = 1,
  assignments = [],
}) {
  const windowStart = zonedInstant(serviceDate, opensAt, timeZone)
  const windowEnd = zonedInstant(serviceDate, closesAt, timeZone)
  const startMs = Date.parse(windowStart)
  const endMs = Date.parse(windowEnd)
  const windowHours = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(0, (endMs - startMs) / 36e5) : 0
  const staff = Math.max(0, Number(requiredStaff) || 0)
  const clipped = []
  for (const item of assignments) {
    if (!COVERING.has(item.state)) continue
    const key = staffKey(item)
    if (!key) continue
    const start = Math.max(Date.parse(item.startsAt), startMs)
    const end = Math.min(Date.parse(item.endsAt), endMs)
    if (end > start) clipped.push({ start, end, key })
  }
  const measured = windowHours > 0 ? sweepWindow(startMs, endMs, clipped, staff) : { coveredMs: 0, gaps: [] }
  const coveredHours = measured.coveredMs / 36e5
  const requiredHours = windowHours * staff
  const acceptedHours = rawHours(assignments, new Set(['accepted']))
  const approvedHours = rawHours(assignments, RAW_APPROVED)
  const proposedHours = rawHours(assignments, new Set(['proposed']))
  const coveringHours = rawHours(assignments, COVERING)
  return {
    requiredHours,
    coveredHours,
    uncoveredHours: Math.max(0, requiredHours - coveredHours),
    acceptedHours,
    approvedHours,
    proposedHours,
    scheduledHours: coveringHours + proposedHours,
    gapHours: Math.max(0, requiredHours - coveredHours),
    gaps: measured.gaps,
    windowStart,
    windowEnd,
  }
}

export function coverageHours(assignments, requiredHours) {
  const acceptedHours = rawHours(assignments, COVERING)
  const approvedHours = rawHours(assignments, RAW_APPROVED)
  const proposedHours = rawHours(assignments, new Set(['proposed']))
  return {
    requiredHours,
    coveredHours: 0,
    uncoveredHours: requiredHours,
    acceptedHours,
    approvedHours,
    proposedHours,
    scheduledHours: acceptedHours + proposedHours,
    gapHours: requiredHours,
    gaps: [],
  }
}

function areaIdOf(room) {
  return room?.coverageAreaId || room?.id || ''
}

function requirementFor(requirements, areaId, serviceDate) {
  return (requirements || [])
    .filter((item) => item.coverageAreaId === areaId && item.effectiveOn <= serviceDate)
    .sort((left, right) => (left.effectiveOn < right.effectiveOn ? 1 : -1))[0]
}

export function nextHandoff(blocks) {
  const confirmed = blocks
    .filter((item) => item.kind === 'confirmed')
    .slice()
    .sort((left, right) => left.startsAt.localeCompare(right.startsAt))
  for (let index = 0; index < confirmed.length - 1; index += 1) {
    const current = confirmed[index]
    const following = confirmed[index + 1]
    if (current.endsAt === following.startsAt && current.staffId !== following.staffId) {
      return { at: current.endsAt, fromId: current.staffId, toId: following.staffId }
    }
  }
  return null
}

/**
 * @param {{
 *   serviceDate: string,
 *   submissions?: object[],
 *   assignments?: object[],
 *   closures?: object[],
 * }} input
 */
export function backupStaff({ serviceDate, submissions = [], assignments = [], closures = [] }) {
  const covering = new Set(
    assignments
      .filter((item) => COVERING.has(item.state) || item.state === 'proposed')
      .map((item) => staffKey(item))
      .filter(Boolean)
  )
  const found = []
  for (const submission of submissions) {
    const id = submission.staffId || submission.clerkUserId
    if (!id || covering.has(id) || found.includes(id)) continue
    const state = effectiveAvailability(serviceDate, submission.rules || [], submission.exceptions || [], closures)
    if (state === 'confirmed') found.push(id)
  }
  return found
}

export function assessInstitution({
  rooms = [],
  operatingDays = [],
  assignments = [],
  requirements = [],
  submissions = [],
  closures = [],
  timeZone = 'America/New_York',
}) {
  const acceptedHours = rawHours(assignments, new Set(['accepted']))
  const approvedHours = rawHours(assignments, RAW_APPROVED)
  const proposedHours = rawHours(assignments, new Set(['proposed']))
  const coveringHours = rawHours(assignments, COVERING)
  const groups = new Map()
  for (const day of operatingDays) {
    const room = rooms.find((item) => item.id === day.roomId)
    const areaId = areaIdOf(room) || day.roomId
    const key = `${areaId}|${day.serviceDate}`
    if (!groups.has(key)) {
      groups.set(key, {
        areaId,
        serviceDate: day.serviceDate,
        opensAt: day.opensAt,
        closesAt: day.closesAt,
        roomIds: [],
        fallbackStaff: room?.coverageAreaId ? 1 : room?.requiredStaff || 1,
      })
    }
    const group = groups.get(key)
    group.roomIds.push(day.roomId)
    if (room?.coverageAreaId) group.fallbackStaff = 1
  }
  const serviceDays = []
  for (const group of groups.values()) {
    const requirement = requirementFor(requirements, group.areaId, group.serviceDate)
    const opensAt = requirement?.opensAt || group.opensAt
    const closesAt = requirement?.closesAt || group.closesAt
    const requiredStaff = requirement?.requiredStaff || group.fallbackStaff
    const zone = requirement?.timeZone || timeZone
    const window = coverageSweep({
      serviceDate: group.serviceDate,
      opensAt,
      closesAt,
      timeZone: zone,
      requiredStaff,
      assignments: [],
    })
    const inWindow = assignments.filter((item) => {
      const room = rooms.find((candidate) => candidate.id === item.roomId)
      const areaId = item.coverageAreaId || areaIdOf(room) || item.roomId
      if (areaId !== group.areaId) return false
      return Date.parse(item.startsAt) < Date.parse(window.windowEnd) && Date.parse(window.windowStart) < Date.parse(item.endsAt)
    })
    const swept = coverageSweep({
      serviceDate: group.serviceDate,
      opensAt,
      closesAt,
      timeZone: zone,
      requiredStaff,
      assignments: inWindow,
    })
    const blocks = inWindow
      .filter((item) => COVERING.has(item.state) || item.state === 'proposed')
      .map((item) => ({
        id: item.id,
        staffId: staffKey(item),
        label: item.staffLabel || staffKey(item),
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        state: item.state,
        kind: COVERING.has(item.state) ? 'confirmed' : 'proposed',
      }))
    const backups = backupStaff({
      serviceDate: group.serviceDate,
      submissions,
      assignments: inWindow,
      closures,
    }).map((id) => ({
      id,
      staffId: id,
      label: id,
      startsAt: swept.windowStart,
      endsAt: swept.windowEnd,
      state: 'available',
      kind: 'backup',
    }))
    serviceDays.push({
      serviceDate: group.serviceDate,
      coverageAreaId: group.areaId,
      requiredHours: swept.requiredHours,
      coveredHours: swept.coveredHours,
      uncoveredHours: swept.uncoveredHours,
      gaps: swept.gaps,
      handoff: nextHandoff(blocks),
      backups,
      blocks: blocks.concat(backups),
    })
  }
  serviceDays.sort((left, right) => left.serviceDate.localeCompare(right.serviceDate))
  const requiredHours = serviceDays.reduce((sum, day) => sum + day.requiredHours, 0)
  const coveredHours = serviceDays.reduce((sum, day) => sum + day.coveredHours, 0)
  const uncoveredHours = serviceDays.reduce((sum, day) => sum + day.uncoveredHours, 0)
  return {
    requiredHours,
    coveredHours,
    uncoveredHours,
    acceptedHours,
    approvedHours,
    proposedHours,
    scheduledHours: coveringHours + proposedHours,
    gapHours: uncoveredHours,
    gaps: serviceDays.flatMap((day) => day.gaps.map((gap) => ({ ...gap, serviceDate: day.serviceDate, coverageAreaId: day.coverageAreaId }))),
    serviceDays,
    uncoveredDates: serviceDays.filter((day) => day.uncoveredHours > 0).map((day) => day.serviceDate),
  }
}

export function deriveActions(input) {
  const actions = []
  const missing = input.expectedPeople - input.submittedPeople
  if (missing > 0) {
    actions.push({ key: 'availability-missing', label: `${missing} availability responses are missing` })
  }
  const unconfirmed = input.assignments.filter((item) => item.state === 'proposed')
  if (unconfirmed.length > 0) {
    actions.push({ key: 'unconfirmed', label: `${unconfirmed.length} assignments are unconfirmed` })
  }
  if (input.uncoveredDates.length > 0) {
    actions.push({ key: 'gaps', label: `${input.uncoveredDates.length} intervals are uncovered` })
  }
  const pending = input.assignments.filter((item) => item.state === 'accepted')
  if (pending.length > 0) {
    actions.push({ key: 'approvals', label: `${pending.length} accepted assignments await approval` })
  }
  return actions
}

export function planImport(existingKeys, rows) {
  const known = new Set(existingKeys)
  const seen = new Set()
  const insert = []
  const duplicate = []
  const unresolved = []
  for (const row of rows) {
    if (!row.identity) {
      unresolved.push(row.sourceKey)
      continue
    }
    if (known.has(row.sourceKey) || seen.has(row.sourceKey)) {
      duplicate.push(row.sourceKey)
      continue
    }
    seen.add(row.sourceKey)
    insert.push(row.sourceKey)
  }
  return { insert, duplicate, unresolved }
}

export function withActiveIdentities(activeIds, rows) {
  const active = new Set(activeIds)
  return rows.map((row) => ({
    ...row,
    identity: row.identity && active.has(row.identity) ? row.identity : null,
  }))
}

const IMPORT_KINDS = new Set(['availability', 'session', 'attendance', 'hours'])
const COUNT_BASIS = new Set(['shift', 'cumulative', 'unknown'])
const REPORT_STATUS = new Set(['interim', 'final'])
const HOUR_ACTIVITIES = new Set(['opening', 'shift', 'break', 'technical', 'coordination'])

function cleanKey(value) {
  const text = String(value || '').trim()
  return text.slice(0, 80)
}

function parseInstant(value) {
  if (value == null || value === '') return null
  const text = String(value)
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/.test(text)) return null
  return Number.isNaN(Date.parse(text)) ? null : text
}

function resolveRoom(row, rooms) {
  const byId = new Map((rooms || []).map((room) => [room.id, room]))
  const byName = new Map((rooms || []).map((room) => [String(room.name || '').toLowerCase(), room]))
  if (row?.roomId && byId.has(row.roomId)) {
    const room = byId.get(row.roomId)
    return { roomId: room.id, room: room.name, unresolved: false }
  }
  const label = String(row?.room || row?.roomLabel || '').trim()
  if (label && byName.has(label.toLowerCase())) {
    const room = byName.get(label.toLowerCase())
    return { roomId: room.id, room: room.name, unresolved: false }
  }
  return { roomId: null, room: label, unresolved: true }
}

function publishedAttendance(rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = row.lineage || row.sourceKey
    const list = groups.get(key) || []
    list.push(row)
    groups.set(key, list)
  }
  const published = []
  for (const list of groups.values()) {
    const finals = list.filter((row) => row.status === 'final')
    const pool = (finals.length ? finals : list).slice().sort((left, right) => left.sourceKey.localeCompare(right.sourceKey))
    published.push(pool[pool.length - 1])
  }
  return published
}

/**
 * Dry-run planner for availability plus historical sessions, attendance, and hours.
 * A repeated source key inserts nothing. An unknown room or identity is not given an invented id.
 * @param {{
 *   rows?: any[],
 *   existingKeys?: any[],
 *   activeIdentities?: any[],
 *   rooms?: any[],
 *   provenance?: string,
 * }} [input]
 * @returns {{
 *   insert: string[],
 *   duplicate: string[],
 *   unresolved: string[],
 *   exceptions: any[],
 *   prepared: any[],
 *   provenance: string,
 *   totals: {
 *     received: number,
 *     insert: number,
 *     duplicate: number,
 *     unresolved: number,
 *     exceptions: number,
 *     scheduledHours: number,
 *     actualHours: number,
 *     publishedEntries: number,
 *     missingCounts: number,
 *     provenance: string,
 *   },
 *   summary: {
 *     received: number,
 *     insert: number,
 *     duplicate: number,
 *     unresolved: number,
 *     exceptions: number,
 *     provenance: string,
 *   },
 * }}
 */
export function planHistoricalImport({ rows = [], existingKeys = [], activeIdentities = [], rooms = [], provenance = 'local-file' }) {
  const known = new Set(existingKeys)
  const seen = new Set()
  const active = new Set(activeIdentities)
  const insert = []
  const duplicate = []
  const unresolved = []
  const exceptions = []
  const prepared = []

  for (const raw of rows) {
    const sourceKey = cleanKey(raw?.sourceKey)
    const kind = raw?.kind || 'availability'
    if (!sourceKey) {
      exceptions.push({ sourceKey: '', code: 'source-key', message: 'A source key is required' })
      continue
    }
    if (!IMPORT_KINDS.has(kind)) {
      exceptions.push({ sourceKey, code: 'kind', message: 'Unknown import kind' })
      continue
    }
    if (known.has(sourceKey) || seen.has(sourceKey)) {
      duplicate.push(sourceKey)
      continue
    }

    const identity = raw?.identity ? String(raw.identity) : ''
    const mappedIdentity = identity && active.has(identity) ? identity : null
    const room = resolveRoom(raw, rooms)
    const flags = []
    let preparedRow = null

    if (kind === 'availability') {
      if (!mappedIdentity) {
        unresolved.push(sourceKey)
        seen.add(sourceKey)
        continue
      }
      preparedRow = {
        kind,
        sourceKey,
        identity: mappedIdentity,
        weekday: raw?.weekday == null || raw?.weekday === '' ? null : Number(raw.weekday),
        onDate: raw?.onDate || null,
        startsAt: raw?.startsAt || null,
        endsAt: raw?.endsAt || null,
        state: raw?.state || 'confirmed',
        startsOn: raw?.startsOn || null,
        endsOn: raw?.endsOn || null,
        flags,
      }
    }

    if (kind === 'session') {
      const scheduledStart = parseInstant(raw?.startsAt)
      const scheduledEnd = parseInstant(raw?.endsAt)
      const actualStart = parseInstant(raw?.actualStartsAt)
      const actualEnd = parseInstant(raw?.actualEndsAt)
      if (!mappedIdentity) {
        unresolved.push(sourceKey)
        seen.add(sourceKey)
        continue
      }
      if (room.unresolved) {
        exceptions.push({ sourceKey, code: 'room', message: 'Room is not mapped', room: room.room || null })
        seen.add(sourceKey)
        continue
      }
      if (!scheduledStart || !scheduledEnd || scheduledEnd <= scheduledStart) {
        exceptions.push({ sourceKey, code: 'interval', message: 'Scheduled interval is invalid' })
        seen.add(sourceKey)
        continue
      }
      if ((actualStart || actualEnd) && (!actualStart || !actualEnd || actualEnd <= actualStart)) {
        exceptions.push({ sourceKey, code: 'actual', message: 'Actual interval is invalid' })
        seen.add(sourceKey)
        continue
      }
      preparedRow = {
        kind,
        sourceKey,
        identity: mappedIdentity,
        roomId: room.roomId,
        room: room.room,
        startsAt: scheduledStart,
        endsAt: scheduledEnd,
        actualStartsAt: actualStart,
        actualEndsAt: actualEnd,
        flags,
      }
    }

    if (kind === 'attendance') {
      const status = String(raw?.status || '')
      const basis = raw?.basis == null || raw?.basis === '' ? null : String(raw.basis)
      const entries = raw?.entries == null || raw?.entries === '' ? null : Number(raw.entries)
      const windowStart = parseInstant(raw?.startsAt)
      const windowEnd = parseInstant(raw?.endsAt)
      if (room.unresolved) {
        exceptions.push({ sourceKey, code: 'room', message: 'Room is not mapped', room: room.room || null })
        seen.add(sourceKey)
        continue
      }
      if (!REPORT_STATUS.has(status)) {
        exceptions.push({ sourceKey, code: 'status', message: 'Attendance status must be interim or final' })
        seen.add(sourceKey)
        continue
      }
      if (entries != null && (!Number.isInteger(entries) || entries < 0)) {
        exceptions.push({ sourceKey, code: 'entries', message: 'Attendance count is invalid' })
        seen.add(sourceKey)
        continue
      }
      if ((windowStart || windowEnd) && (!windowStart || !windowEnd || windowEnd <= windowStart)) {
        exceptions.push({ sourceKey, code: 'interval', message: 'Attendance window is invalid' })
        seen.add(sourceKey)
        continue
      }
      if (entries == null) flags.push('missing-count')
      if (!basis || basis === 'unknown' || !COUNT_BASIS.has(basis)) flags.push('unresolved-basis')
      preparedRow = {
        kind,
        sourceKey,
        lineage: cleanKey(raw?.lineage || sourceKey),
        roomId: room.roomId,
        room: room.room,
        entries,
        status,
        basis: basis && COUNT_BASIS.has(basis) ? basis : 'unknown',
        startsAt: windowStart,
        endsAt: windowEnd,
        flags,
      }
    }

    if (kind === 'hours') {
      const startedAt = parseInstant(raw?.startedAt)
      const endedAt = parseInstant(raw?.endedAt)
      const activity = String(raw?.activity || '')
      if (!mappedIdentity) {
        unresolved.push(sourceKey)
        seen.add(sourceKey)
        continue
      }
      if (!HOUR_ACTIVITIES.has(activity) || !startedAt || !endedAt || endedAt <= startedAt) {
        exceptions.push({ sourceKey, code: 'hours', message: 'Working hours are invalid' })
        seen.add(sourceKey)
        continue
      }
      preparedRow = { kind, sourceKey, identity: mappedIdentity, activity, startedAt, endedAt, flags }
    }

    if (!preparedRow) continue
    seen.add(sourceKey)
    insert.push(sourceKey)
    prepared.push(preparedRow)
  }

  const attendance = publishedAttendance(prepared.filter((row) => row.kind === 'attendance'))
  let publishedEntries = 0
  let missingCounts = 0
  for (const row of attendance) {
    if (row.entries == null) missingCounts += 1
    else publishedEntries += row.entries
  }
  const scheduledHours = prepared
    .filter((row) => row.kind === 'session')
    .reduce((total, row) => total + hoursBetween(row.startsAt, row.endsAt), 0)
  const actualHours = prepared
    .filter((row) => row.kind === 'hours')
    .reduce((total, row) => total + hoursBetween(row.startedAt, row.endedAt), 0)

  return {
    insert,
    duplicate,
    unresolved,
    exceptions,
    prepared,
    provenance,
    totals: {
      received: rows.length,
      insert: insert.length,
      duplicate: duplicate.length,
      unresolved: unresolved.length,
      exceptions: exceptions.length,
      scheduledHours,
      actualHours,
      publishedEntries,
      missingCounts,
      provenance,
    },
    summary: {
      received: rows.length,
      insert: insert.length,
      duplicate: duplicate.length,
      unresolved: unresolved.length,
      exceptions: exceptions.length,
      provenance,
    },
  }
}
