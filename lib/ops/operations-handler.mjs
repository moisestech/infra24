import { authorizeMutation, institutionalRoleFromMembership } from './access-core.mjs'
import { conflictIds, coverageHours, deriveActions, planImport, withActiveIdentities } from './schedule-core.mjs'
import {
  acceptAssignment,
  activeMemberIds,
  approveAssignment,
  cancelAssignment,
  countAudits,
  createAvailability,
  createClosure,
  editAssignment,
  membership,
  proposeAssignment,
  publishAssignment,
  readWorkspace,
  recordAttendance,
  recordAudit,
  recordIncident,
  recordWorkingHours,
  replaceAssignment,
  resolveOrganization,
  saveChecklist,
  setRequiredStaff,
  sourceKeys,
  upsertOperatingDay,
} from './local-store.mjs'

const AVAILABILITY_STATES = new Set(['unknown', 'tentative', 'confirmed', 'unavailable'])
const FELLOW_MEMBERSHIPS = new Set(['resident', 'member', 'fellow'])

function fail(status, error) {
  return { status, body: { error } }
}

function invalid(message) {
  const error = new Error(message)
  error.code = 'invalid'
  throw error
}

function assertToken(value, label) {
  const text = String(value || '')
  if (!/^[A-Za-z0-9_.:@-]{1,80}$/.test(text)) invalid(`invalid ${label}`)
  return text
}

function assertUuid(value, label) {
  const text = String(value || '')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)) {
    invalid(`invalid ${label}`)
  }
  return text
}

function optionalDate(value, label) {
  if (value == null || value === '') return null
  const text = String(value)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) invalid(`invalid ${label}`)
  return text
}

function optionalTime(value, label) {
  if (value == null || value === '') return null
  const text = String(value)
  if (!/^\d{2}:\d{2}$/.test(text)) invalid(`invalid ${label}`)
  return `${text}:00`
}

function optionalWeekday(value) {
  if (value == null || value === '') return null
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0 || number > 6) invalid('invalid weekday')
  return number
}

function assertTimestamp(value, label) {
  const text = String(value || '')
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/.test(text)) invalid(`invalid ${label}`)
  return text.length === 17 ? `${text.slice(0, 16)}:00Z` : text
}

function assertState(value) {
  const text = String(value || 'confirmed')
  if (!AVAILABILITY_STATES.has(text)) invalid('invalid availability state')
  return text
}

function assertRevision(value) {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) invalid('invalid revision')
  return number
}

function rejectsRemote(body) {
  return /https?:|drive\.google|docs\.google/i.test(JSON.stringify(body || {}))
}

function hoursOnDay(opensAt, closesAt) {
  const [startHour, startMinute] = opensAt.slice(0, 5).split(':').map(Number)
  const [endHour, endMinute] = closesAt.slice(0, 5).split(':').map(Number)
  return Math.max(0, (endHour * 60 + endMinute - (startHour * 60 + startMinute)) / 60)
}

function parseWorkspace(raw) {
  const rooms = raw.rooms.map((line) => {
    const [id, name, requiredStaff] = line.split('|')
    return { id, name, requiredStaff: Number(requiredStaff) }
  })
  const operatingDays = raw.operatingDays.map((line) => {
    const [roomId, serviceDate, opensAt, closesAt] = line.split('|')
    return { roomId, serviceDate, opensAt, closesAt }
  })
  const assignments = raw.assignments.map((line) => {
    const [id, clerkUserId, startsAt, endsAt, state, revision, roomId] = line.split('|')
    return { id, clerkUserId, startsAt, endsAt, state, revision: Number(revision), roomId }
  })
  const submissions = raw.submissions.map((line) => {
    const [id, clerkUserId, sourceKey, verification, receivedAt, recordedBy, source] = line.split('|')
    return { id, clerkUserId, sourceKey, verification, receivedAt, recordedBy, source, rules: [], exceptions: [] }
  })
  const byId = new Map(submissions.map((item) => [item.id, item]))
  for (const line of raw.rules) {
    const [submissionId, weekday, onDate, startsAt, endsAt, state] = line.split('|')
    const parent = byId.get(submissionId)
    if (!parent) continue
    parent.rules.push({
      weekday: weekday === '' ? null : Number(weekday),
      onDate: onDate || null,
      startsAt: startsAt || null,
      endsAt: endsAt || null,
      state,
    })
  }
  for (const line of raw.exceptions) {
    const [submissionId, startsOn, endsOn, state] = line.split('|')
    const parent = byId.get(submissionId)
    if (!parent) continue
    parent.exceptions.push({ startsOn, endsOn, state })
  }
  const closures = raw.closures.map((line) => {
    const [startsOn, endsOn] = line.split('|')
    return { startsOn, endsOn }
  })
  const members = raw.members.map((line) => {
    const [clerkUserId, role, active] = line.split('|')
    return { clerkUserId, role, active: active === 't' || active === 'true' }
  })
  const attendance = raw.attendance.map((line) => {
    const [id, roomId, recordedAt, entries, reversesEventId] = line.split('|')
    return { id, roomId, recordedAt, entries: Number(entries), reversesEventId: reversesEventId || null }
  })
  const checklists = raw.checklists.map((line) => {
    const [id, roomId, serviceDate, kind, completedBy] = line.split('|')
    return { id, roomId, serviceDate, kind, completedBy }
  })
  const incidents = raw.incidents.map((line) => {
    const [id, roomId, summary, state] = line.split('|')
    return { id, roomId: roomId || null, summary, state }
  })
  const workingHours = raw.workingHours.map((line) => {
    const [id, clerkUserId, activity, startedAt, endedAt, reviewState] = line.split('|')
    return { id, clerkUserId, activity, startedAt, endedAt, reviewState }
  })
  return { rooms, operatingDays, assignments, submissions, closures, members, attendance, checklists, incidents, workingHours }
}

export async function buildSnapshot(orgId, role, actorId) {
  const parsed = parseWorkspace(await readWorkspace(orgId))
  const assignments =
    role === 'fellow'
      ? parsed.assignments.filter((item) => item.state === 'published' || item.state === 'completed')
      : parsed.assignments
  const availability =
    role === 'fellow' ? parsed.submissions.filter((item) => item.clerkUserId === actorId) : parsed.submissions
  const fellows = parsed.members.filter((member) => member.active && FELLOW_MEMBERSHIPS.has(member.role))
  const submitted = new Set(parsed.submissions.map((item) => item.clerkUserId))
  const submittedPeople = fellows.filter((member) => submitted.has(member.clerkUserId)).length
  const required = parsed.operatingDays.reduce((sum, day) => {
    const room = parsed.rooms.find((item) => item.id === day.roomId)
    return sum + hoursOnDay(day.opensAt, day.closesAt) * (room?.requiredStaff || 1)
  }, 0)
  const uncoveredDates = [
    ...new Set(
      parsed.operatingDays
        .filter(
          (day) =>
            !parsed.assignments.some(
              (item) =>
                item.startsAt.slice(0, 10) === day.serviceDate &&
                ['accepted', 'approved', 'published', 'completed'].includes(item.state)
            )
        )
        .map((day) => day.serviceDate)
    ),
  ]
  const actions =
    role === 'coordinator' || role === 'reviewer'
      ? deriveActions({
          expectedPeople: fellows.length,
          submittedPeople,
          assignments: parsed.assignments,
          uncoveredDates,
        })
      : []
  return {
    role,
    actorId,
    organizationId: orgId,
    rooms: parsed.rooms,
    operatingDays: parsed.operatingDays,
    closures: parsed.closures,
    assignments,
    availability,
    coverage: coverageHours(role === 'fellow' ? assignments : parsed.assignments, required),
    conflicts: conflictIds(assignments),
    actions,
    responses: { expected: fellows.length, submitted: submittedPeople },
    members: role === 'fellow' ? parsed.members.filter((member) => member.clerkUserId === actorId) : parsed.members,
    attendance: role === 'fellow' ? [] : parsed.attendance,
    checklists: role === 'fellow' ? [] : parsed.checklists,
    incidents: role === 'fellow' ? [] : parsed.incidents,
    workingHours: role === 'fellow' ? [] : parsed.workingHours,
  }
}

function normalizeRow(row) {
  return {
    sourceKey: assertToken(row?.sourceKey, 'source key'),
    identity: row?.identity ? String(row.identity) : null,
    weekday: optionalWeekday(row?.weekday),
    onDate: optionalDate(row?.onDate, 'date'),
    startsAt: optionalTime(row?.startsAt, 'start time'),
    endsAt: optionalTime(row?.endsAt, 'end time'),
    startsOn: optionalDate(row?.startsOn, 'exception start'),
    endsOn: optionalDate(row?.endsOn, 'exception end'),
    state: assertState(row?.state || 'confirmed'),
  }
}

async function planLocalImport(orgId, body) {
  if (!Array.isArray(body?.rows)) invalid('invalid import')
  const prepared = withActiveIdentities(await activeMemberIds(orgId), body.rows.map(normalizeRow))
  const plan = planImport(await sourceKeys(orgId), prepared)
  const provenance = String(body.provenance || 'local-file').replace(/[^A-Za-z0-9_.: ()-]/g, '').slice(0, 120) || 'local-file'
  return {
    prepared,
    provenance,
    ...plan,
    summary: {
      received: prepared.length,
      insert: plan.insert.length,
      duplicate: plan.duplicate.length,
      unresolved: plan.unresolved.length,
      provenance,
    },
  }
}

function respond(error) {
  if (error.code === 'shorten') return fail(409, 'Accepted hours were not shortened')
  if (error.code === 'stale') return fail(409, 'Stale revision')
  if (error.code === 'state') return fail(409, 'That assignment cannot change from its current state')
  if (error.code === 'missing') return fail(404, 'Assignment not found')
  if (error.code === 'invalid') return fail(400, error.message)
  if (String(error.message || '').includes('OPS_DATABASE_URL')) {
    return fail(503, 'Operations database is unavailable')
  }
  return fail(500, 'Request failed')
}

export async function handleOperations({ userId, orgKey, method, body }) {
  if (!userId) return fail(401, 'Unauthorized')
  try {
    const orgToken = assertToken(orgKey, 'organization')
    const org = await resolveOrganization(orgToken)
    if (!org) return fail(404, 'Organization not found')
    const record = await membership(org.id, userId)
    if (!record?.active) return fail(403, 'Forbidden')
    const role = institutionalRoleFromMembership(record.role)
    if (!authorizeMutation(role, 'read', userId, userId)) return fail(403, 'Forbidden')
    if (method === 'GET') return { status: 200, body: await buildSnapshot(org.id, role, userId) }
    if (rejectsRemote(body)) return fail(400, 'Local import does not fetch remote files')

    const action = String(body?.action || '')
    const subjectId = body?.subjectId ? assertToken(body.subjectId, 'subject') : userId
    const permission =
      action === 'publish' ? 'publish' : action === 'availability' ? 'edit-availability' : 'edit-schedule'
    if (!authorizeMutation(role, permission, userId, subjectId)) return fail(403, 'Forbidden')

    if (action === 'availability') {
      const sourceKey = assertToken(body.sourceKey, 'source key')
      let exception = null
      if (body.exceptionStartsOn || body.exceptionEndsOn) {
        const startsOn = optionalDate(body.exceptionStartsOn, 'exception start')
        const endsOn = optionalDate(body.exceptionEndsOn, 'exception end')
        if (!startsOn || !endsOn) invalid('invalid exception')
        exception = { startsOn, endsOn, state: assertState(body.exceptionState || 'unavailable') }
      }
      const saved = await createAvailability({
        orgId: org.id,
        actorId: userId,
        subjectId,
        sourceKey,
        weekday: optionalWeekday(body.weekday),
        onDate: optionalDate(body.onDate, 'date'),
        startsAt: optionalTime(body.startsAt, 'start time'),
        endsAt: optionalTime(body.endsAt, 'end time'),
        state: assertState(body.state || 'confirmed'),
        source: userId === subjectId ? 'self' : 'coordinator',
        exception,
      })
      return { status: saved.inserted ? 201 : 200, body: saved }
    }

    if (action === 'propose') {
      const saved = await proposeAssignment({
        orgId: org.id,
        roomId: assertUuid(body.roomId, 'room'),
        subjectId,
        startsAt: assertTimestamp(body.startsAt, 'start'),
        endsAt: assertTimestamp(body.endsAt, 'end'),
      })
      return { status: 201, body: saved }
    }

    if (action === 'edit') {
      const saved = await editAssignment({
        orgId: org.id,
        assignmentId: assertUuid(body.assignmentId, 'assignment'),
        revision: assertRevision(body.revision),
        endsAt: assertTimestamp(body.endsAt, 'end'),
      })
      return { status: 200, body: saved }
    }

    if (action === 'cancel') {
      const saved = await cancelAssignment({
        orgId: org.id,
        assignmentId: assertUuid(body.assignmentId, 'assignment'),
        revision: assertRevision(body.revision),
      })
      return { status: 200, body: saved }
    }

    if (action === 'replace') {
      const saved = await replaceAssignment({
        orgId: org.id,
        assignmentId: assertUuid(body.assignmentId, 'assignment'),
        revision: assertRevision(body.revision),
        roomId: assertUuid(body.roomId, 'room'),
        subjectId,
        startsAt: assertTimestamp(body.startsAt, 'start'),
        endsAt: assertTimestamp(body.endsAt, 'end'),
      })
      return { status: 201, body: saved }
    }

    if (action === 'accept' || action === 'approve' || action === 'publish') {
      const input = {
        orgId: org.id,
        assignmentId: assertUuid(body.assignmentId, 'assignment'),
        revision: assertRevision(body.revision),
      }
      const saved =
        action === 'accept' ? await acceptAssignment(input) : action === 'approve' ? await approveAssignment(input) : await publishAssignment(input)
      return { status: 200, body: saved }
    }

    if (action === 'operating-day') {
      const serviceDate = optionalDate(body.serviceDate, 'service date')
      const opensAt = optionalTime(body.opensAt, 'open')
      const closesAt = optionalTime(body.closesAt, 'close')
      if (!serviceDate || !opensAt || !closesAt) invalid('invalid operating hours')
      const saved = await upsertOperatingDay({
        orgId: org.id,
        roomId: assertUuid(body.roomId, 'room'),
        serviceDate,
        opensAt,
        closesAt,
      })
      return { status: 200, body: saved }
    }

    if (action === 'required-staff') {
      const requiredStaff = Number(body.requiredStaff)
      if (!Number.isInteger(requiredStaff) || requiredStaff < 1 || requiredStaff > 20) invalid('invalid required staff')
      return { status: 200, body: await setRequiredStaff({ orgId: org.id, roomId: assertUuid(body.roomId, 'room'), requiredStaff }) }
    }

    if (action === 'closure') {
      const startsOn = optionalDate(body.startsOn, 'closure start')
      const endsOn = optionalDate(body.endsOn, 'closure end')
      if (!startsOn || !endsOn) invalid('invalid closure')
      const saved = await createClosure({ orgId: org.id, startsOn, endsOn })
      return { status: 201, body: saved }
    }

    if (action === 'attendance') {
      const entries = Number(body.entries)
      if (!Number.isInteger(entries) || entries < 1 || entries > 10000) invalid('invalid attendance count')
      const saved = await recordAttendance({
        orgId: org.id,
        roomId: assertUuid(body.roomId, 'room'),
        entries,
        reversesEventId: body.reversesEventId ? assertUuid(body.reversesEventId, 'attendance event') : null,
      })
      return { status: 201, body: saved }
    }

    if (action === 'checklist') {
      const kind = String(body.kind || '')
      if (kind !== 'opening' && kind !== 'closing') invalid('invalid checklist')
      const serviceDate = optionalDate(body.serviceDate, 'service date')
      if (!serviceDate) invalid('invalid checklist')
      const saved = await saveChecklist({
        orgId: org.id,
        roomId: assertUuid(body.roomId, 'room'),
        serviceDate,
        kind,
        completedBy: userId,
      })
      return { status: 200, body: saved }
    }

    if (action === 'incident') {
      const summary = String(body.summary || '').replace(/[|\r\n]/g, ' ').trim().slice(0, 240)
      if (!summary) invalid('invalid incident')
      const saved = await recordIncident({
        orgId: org.id,
        roomId: body.roomId ? assertUuid(body.roomId, 'room') : null,
        summary,
      })
      return { status: 201, body: saved }
    }

    if (action === 'working-hours') {
      const activity = String(body.activity || '')
      if (!['opening', 'shift', 'break', 'technical', 'coordination'].includes(activity)) invalid('invalid activity')
      const saved = await recordWorkingHours({
        orgId: org.id,
        clerkUserId: subjectId,
        activity,
        startedAt: assertTimestamp(body.startedAt, 'start'),
        endedAt: assertTimestamp(body.endedAt, 'end'),
      })
      return { status: 201, body: saved }
    }

    if (action === 'import-preview' || action === 'import-confirm') {
      const planned = await planLocalImport(org.id, body)
      const report = {
        insert: planned.insert,
        duplicate: planned.duplicate,
        unresolved: planned.unresolved,
        summary: planned.summary,
        provenance: planned.provenance,
      }
      if (action === 'import-preview') {
        return { status: 200, body: { ...report, written: 0, audits: await countAudits(org.id) } }
      }
      if (body.confirm !== true) return fail(400, 'Confirmation is required before import')
      let written = 0
      for (const sourceKey of planned.insert) {
        const row = planned.prepared.find((item) => item.sourceKey === sourceKey && item.identity)
        if (!row) continue
        const saved = await createAvailability({
          orgId: org.id,
          actorId: userId,
          subjectId: row.identity,
          sourceKey: row.sourceKey,
          weekday: row.weekday,
          onDate: row.onDate,
          startsAt: row.startsAt,
          endsAt: row.endsAt,
          state: row.state,
          source: 'coordinator',
          exception:
            row.startsOn && row.endsOn
              ? { startsOn: row.startsOn, endsOn: row.endsOn, state: row.state }
              : null,
        })
        if (saved.inserted) written += 1
      }
      await recordAudit(org.id, userId, `import ${planned.provenance}`)
      return {
        status: 200,
        body: {
          insert: planned.insert,
          duplicate: planned.duplicate,
          unresolved: planned.unresolved,
          summary: planned.summary,
          provenance: planned.provenance,
          written,
        },
      }
    }

    return fail(400, 'Unknown action')
  } catch (error) {
    return respond(error)
  }
}
