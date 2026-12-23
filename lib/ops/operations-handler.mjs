import { authorizeMutation, institutionalRoleFromMembership } from './access-core.mjs'
import { projectClientReport, publicStaffName } from './client-report.mjs'
import { hashReportToken, mintReportToken } from './report-access.mjs'
import { issuedReportAccessPath } from './report-fragment-exchange.mjs'
import {
  approvedHoursReport,
  assessInstitution,
  conflictIds,
  deriveActions,
  planHistoricalImport,
  planImport,
  withActiveIdentities,
} from './schedule-core.mjs'
import {
  acceptAssignment,
  activeMemberIds,
  approveAssignment,
  approveWorkingHours,
  assertOpsDatabase,
  cancelAssignment,
  countAudits,
  createAvailability,
  createClosure,
  editAssignment,
  historicalSourceKeys,
  insertHistoricalAttendance,
  insertHistoricalHours,
  insertHistoricalSession,
  issueReportGrant,
  membership,
  proposeAssignment,
  publishAssignment,
  readReportSources,
  readWorkingHourRows,
  readWorkspace,
  recordAttendance,
  recordAudit,
  recordIncident,
  recordWorkingHours,
  registerStaff,
  replaceAssignment,
  reportIdentityKeys,
  reportRooms,
  resolveOrganization,
  resolveSubject,
  revokeReportGrant,
  saveChecklist,
  saveReportSnapshot,
  setRequiredStaff,
  sourceKeys,
  setTenant,
  upsertOperatingDay,
  withRestrictedSession,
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

function parseWorkspace(raw) {
  const rooms = raw.rooms.map((line) => {
    const [id, name, requiredStaff, coverageAreaId] = line.split('|')
    return { id, name, requiredStaff: Number(requiredStaff), coverageAreaId: coverageAreaId || null }
  })
  const requirements = (raw.requirements || []).map((line) => {
    const [coverageAreaId, effectiveOn, requiredStaff, opensAt, closesAt] = line.split('|')
    return {
      coverageAreaId,
      effectiveOn,
      requiredStaff: Number(requiredStaff),
      opensAt: opensAt || null,
      closesAt: closesAt || null,
    }
  })
  const identities = (raw.identities || []).map((line) => {
    const [id, label, identityState, clerkUserId] = line.split('|')
    return { id, label, identityState, clerkUserId: clerkUserId || null }
  })
  const operatingDays = raw.operatingDays.map((line) => {
    const [roomId, serviceDate, opensAt, closesAt] = line.split('|')
    return { roomId, serviceDate, opensAt, closesAt }
  })
  const assignments = raw.assignments.map((line) => {
    const [id, clerkUserId, startsAt, endsAt, state, revision, roomId, staffIdentityId, staffLabel] = line.split('|')
    const identity = staffIdentityId || ''
    return {
      id,
      clerkUserId,
      staffIdentityId: identity || null,
      staffId: identity || clerkUserId,
      staffLabel: staffLabel || clerkUserId || identity,
      startsAt,
      endsAt,
      state,
      revision: Number(revision),
      roomId,
    }
  })
  const submissions = raw.submissions.map((line) => {
    const [id, clerkUserId, sourceKey, verification, receivedAt, recordedBy, source, staffIdentityId] = line.split('|')
    return {
      id,
      clerkUserId,
      staffIdentityId: staffIdentityId || null,
      staffId: staffIdentityId || clerkUserId,
      sourceKey,
      verification,
      receivedAt,
      recordedBy,
      source,
      rules: [],
      exceptions: [],
    }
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
  return {
    rooms,
    requirements,
    identities,
    operatingDays,
    assignments,
    submissions,
    closures,
    members,
    attendance,
    checklists,
    incidents,
    workingHours,
  }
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
  const submitted = new Set(parsed.submissions.map((item) => item.staffId || item.clerkUserId))
  const submittedPeople = fellows.filter((member) => submitted.has(member.clerkUserId)).length
  const assessed = assessInstitution({
    rooms: parsed.rooms,
    operatingDays: parsed.operatingDays,
    assignments: parsed.assignments,
    requirements: parsed.requirements,
    submissions: parsed.submissions,
    closures: parsed.closures,
  })
  const uncoveredDates = assessed.uncoveredDates
    const labelFor = (id) => parsed.identities.find((item) => item.id === id || item.label === id)?.label || id
    const serviceDays = assessed.serviceDays.map((day) => {
      const attendanceOutstanding = []
    for (const roomId of parsed.operatingDays.filter((item) => item.serviceDate === day.serviceDate).map((item) => item.roomId)) {
      const room = parsed.rooms.find((item) => item.id === roomId)
      const counted = parsed.attendance.some((item) => item.roomId === roomId && item.recordedAt.slice(0, 10) === day.serviceDate)
      if (!counted) attendanceOutstanding.push({ roomId, name: room?.name || 'Room', reason: 'Attendance count unknown' })
      for (const kind of ['opening', 'closing']) {
        const done = parsed.checklists.some((item) => item.roomId === roomId && item.serviceDate === day.serviceDate && item.kind === kind)
        if (!done) attendanceOutstanding.push({ roomId, name: room?.name || 'Room', reason: `${kind} report missing` })
      }
    }
      return {
        ...day,
        attendanceOutstanding,
        backups: day.backups.map((item) => ({ ...item, label: labelFor(item.staffId) })),
        blocks: day.blocks.map((item) => ({ ...item, label: labelFor(item.staffId) })),
        handoff: day.handoff
          ? { ...day.handoff, fromLabel: labelFor(day.handoff.fromId), toLabel: labelFor(day.handoff.toId) }
          : null,
      }
    })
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
    identities: role === 'fellow' ? [] : parsed.identities,
    operatingDays: parsed.operatingDays,
    closures: parsed.closures,
    assignments,
    availability,
    coverage: {
      requiredHours: assessed.requiredHours,
      coveredHours: assessed.coveredHours,
      uncoveredHours: assessed.uncoveredHours,
      acceptedHours: assessed.acceptedHours,
      approvedHours: assessed.approvedHours,
      proposedHours: assessed.proposedHours,
      scheduledHours: assessed.scheduledHours,
      gapHours: assessed.gapHours,
      gaps: assessed.gaps,
    },
    serviceDays: role === 'fellow' ? [] : serviceDays,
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
  const provenance = String(body.provenance || 'local-file').replace(/[^A-Za-z0-9_.: ()-]/g, '').slice(0, 120) || 'local-file'
  const historical = body.rows.some((row) => row?.kind && row.kind !== 'availability')
  if (!historical) {
    const prepared = withActiveIdentities(await activeMemberIds(orgId), body.rows.map(normalizeRow))
    const plan = planImport(await sourceKeys(orgId), prepared)
    return {
      prepared,
      provenance,
      historical: false,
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
  const plan = planHistoricalImport({
    rows: body.rows,
    existingKeys: await historicalSourceKeys(orgId),
    activeIdentities: await reportIdentityKeys(orgId),
    rooms: await reportRooms(orgId),
    provenance,
  })
  return { ...plan, historical: true }
}

function respond(error) {
  if (error.code === 'shorten') return fail(409, 'Accepted hours were not shortened')
  if (error.code === 'stale') return fail(409, 'Stale revision')
  if (error.code === 'state') return fail(409, 'That assignment cannot change from its current state')
  if (error.code === 'missing') return fail(404, 'Assignment not found')
  if (error.code === 'invalid') return fail(400, error.message)
  if (/cross-tenant/i.test(String(error.message || ''))) return fail(400, 'That record belongs to another organization')
  if (error.code === '42501' || /row-level security/i.test(String(error.message || ''))) {
    return fail(403, 'That record is outside this organization')
  }
  if (String(error.message || '').includes('OPS_DATABASE_URL')) {
    return fail(503, 'Operations database is unavailable')
  }
  return fail(500, 'Request failed')
}

export async function handleOperations({ userId, orgKey, method, body }) {
  if (!userId) return fail(401, 'Unauthorized')
  try {
    const orgToken = assertToken(orgKey, 'organization')
    return await withRestrictedSession(async () => {
    const org = await resolveOrganization(orgToken)
    if (!org) return fail(404, 'Organization not found')
    await setTenant(org.id, userId, '')
    const record = await membership(org.id, userId)
    if (!record?.active) return fail(403, 'Forbidden')
    const role = institutionalRoleFromMembership(record.role)
    await setTenant(org.id, userId, role || '')
    if (!authorizeMutation(role, 'read', userId, userId)) return fail(403, 'Forbidden')
    if (method === 'GET') return { status: 200, body: await buildSnapshot(org.id, role, userId) }
    if (rejectsRemote(body)) return fail(400, 'Local import does not fetch remote files')

    const action = String(body?.action || '')
    const subjectId = body?.subjectId ? assertToken(body.subjectId, 'subject') : userId
    const permission =
      action === 'publish' || action === 'publish-report' || action === 'issue-report-link' || action === 'revoke-report-link'
        ? 'publish'
        : action === 'availability' || action === 'working-hours'
          ? 'edit-availability'
          : 'edit-schedule'
    if (!authorizeMutation(role, permission, userId, subjectId)) return fail(403, 'Forbidden')

    if (action === 'register-fellow') {
      const label = assertToken(body.label || body.subjectId, 'fellow')
      const saved = await registerStaff({ orgId: org.id, label })
      await recordAudit(org.id, userId, `register ${label} ${saved.identityState}`)
      return { status: saved.inserted ? 201 : 200, body: saved }
    }

    const subject = await resolveSubject(org.id, subjectId)
    if (!subject && action !== 'closure' && action !== 'operating-day' && action !== 'required-staff' && action !== 'attendance' && action !== 'checklist' && action !== 'incident' && !['edit', 'cancel', 'accept', 'approve', 'publish', 'import-preview', 'import-confirm', 'publish-report', 'issue-report-link', 'revoke-report-link'].includes(action)) {
      return fail(400, 'Staff identity is unresolved')
    }

    if (action === 'availability') {
      const sourceKey = assertToken(body.sourceKey, 'source key')
      let exception = null
      if (body.exceptionStartsOn || body.exceptionEndsOn) {
        const startsOn = optionalDate(body.exceptionStartsOn, 'exception start')
        const endsOn = optionalDate(body.exceptionEndsOn, 'exception end')
        if (!startsOn || !endsOn) invalid('invalid exception')
        exception = { startsOn, endsOn, state: assertState(body.exceptionState || 'unavailable') }
      }
      if (!subject) return fail(400, 'Staff identity is unresolved')
      const saved = await createAvailability({
        orgId: org.id,
        actorId: userId,
        subjectId: subject.clerkUserId,
        sourceKey,
        weekday: optionalWeekday(body.weekday),
        onDate: optionalDate(body.onDate, 'date'),
        startsAt: optionalTime(body.startsAt, 'start time'),
        endsAt: optionalTime(body.endsAt, 'end time'),
        state: assertState(body.state || 'confirmed'),
        source: userId === subjectId ? 'self' : 'coordinator',
        exception,
        staffIdentityId: subject?.staffIdentityId || null,
      })
      await recordAudit(org.id, userId, `availability ${sourceKey}`)
      return { status: saved.inserted ? 201 : 200, body: saved }
    }

    if (action === 'propose') {
      if (!subject) return fail(400, 'Staff identity is unresolved')
      const saved = await proposeAssignment({
        orgId: org.id,
        roomId: assertUuid(body.roomId, 'room'),
        clerkUserId: subject.clerkUserId,
        staffIdentityId: subject.staffIdentityId,
        startsAt: assertTimestamp(body.startsAt, 'start'),
        endsAt: assertTimestamp(body.endsAt, 'end'),
      })
      await recordAudit(org.id, userId, `propose ${saved.id}`)
      return { status: 201, body: saved }
    }

    if (action === 'edit') {
      const assignmentId = assertUuid(body.assignmentId, 'assignment')
      const saved = await editAssignment({
        orgId: org.id,
        assignmentId,
        revision: assertRevision(body.revision),
        endsAt: assertTimestamp(body.endsAt, 'end'),
      })
      await recordAudit(org.id, userId, `edit ${assignmentId} revision ${saved.revision}`)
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
        clerkUserId: subject?.clerkUserId || null,
        staffIdentityId: subject?.staffIdentityId || null,
        startsAt: assertTimestamp(body.startsAt, 'start'),
        endsAt: assertTimestamp(body.endsAt, 'end'),
      })
      await recordAudit(org.id, userId, `replace ${body.assignmentId} with ${saved.id}`)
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
      await recordAudit(org.id, userId, `${action} ${input.assignmentId} revision ${saved.revision}`)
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

    if (action === 'approve-hours') {
      const saved = await approveWorkingHours({
        orgId: org.id,
        hoursId: assertUuid(body.hoursId, 'working hours'),
      })
      await recordAudit(org.id, userId, `approve hours ${saved.id}`)
      return { status: 200, body: saved }
    }

    if (action === 'export-hours') {
      const startsOn = optionalDate(body.startsOn, 'period start')
      const endsOn = optionalDate(body.endsOn, 'period end')
      if (!startsOn || !endsOn || endsOn < startsOn) invalid('invalid reporting period')
      const rows = (await readWorkingHourRows(org.id)).map((line) => {
        const [clerkUserId, activity, startedAt, endedAt, reviewState] = line.split('|')
        return { clerkUserId, activity, startedAt, endedAt, reviewState }
      })
      const report = approvedHoursReport(rows, startsOn, endsOn)
      await recordAudit(org.id, userId, `export approved hours ${startsOn} ${endsOn}`)
      return { status: 200, body: { source: 'approved-working-hours', startsOn, endsOn, report } }
    }

    if (action === 'working-hours') {
      const activity = String(body.activity || '')
      if (!['opening', 'shift', 'break', 'technical', 'coordination'].includes(activity)) invalid('invalid activity')
      if (!subject) return fail(400, 'Staff identity is unresolved')
      const saved = await recordWorkingHours({
        orgId: org.id,
        clerkUserId: subject.clerkUserId,
        staffIdentityId: subject.staffIdentityId,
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
        exceptions: planned.exceptions || [],
        totals: planned.totals || null,
        summary: planned.summary,
        provenance: planned.provenance,
      }
      if (action === 'import-preview') {
        return { status: 200, body: { ...report, written: 0, audits: await countAudits(org.id) } }
      }
      if (body.confirm !== true) return fail(400, 'Confirmation is required before import')
      if (assertOpsDatabase() !== 'local') {
        return { status: 200, body: { ...report, written: 0 } }
      }
      let written = 0
      if (!planned.historical) {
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
      } else {
        for (const row of planned.prepared) {
          if (row.kind === 'availability') {
            const saved = await createAvailability({
              orgId: org.id,
              actorId: userId,
              subjectId: row.identity,
              sourceKey: row.sourceKey,
              weekday: row.weekday,
              onDate: row.onDate,
              startsAt: row.startsAt,
              endsAt: row.endsAt,
              state: row.state || 'confirmed',
              source: 'coordinator',
              exception:
                row.startsOn && row.endsOn
                  ? { startsOn: row.startsOn, endsOn: row.endsOn, state: row.state || 'unavailable' }
                  : null,
            })
            if (saved.inserted) written += 1
            continue
          }
          const subject = row.identity ? await resolveSubject(org.id, row.identity) : null
          if (row.kind === 'session') {
            if (!subject) continue
            const saved = await insertHistoricalSession(org.id, {
              ...row,
              clerkUserId: subject?.clerkUserId || null,
              staffIdentityId: subject?.staffIdentityId || null,
            })
            if (saved.inserted) written += 1
          }
          if (row.kind === 'attendance') {
            const saved = await insertHistoricalAttendance(org.id, row)
            if (saved.inserted) written += 1
          }
          if (row.kind === 'hours') {
            if (!subject) continue
            const saved = await insertHistoricalHours(org.id, {
              ...row,
              clerkUserId: subject?.clerkUserId || null,
              staffIdentityId: subject?.staffIdentityId || null,
            })
            if (saved.inserted) written += 1
          }
        }
      }
      await recordAudit(org.id, userId, `import ${planned.provenance}`)
      return { status: 200, body: { ...report, written } }
    }

    if (action === 'publish-report') {
      const startsOn = optionalDate(body.startsOn, 'period start')
      const endsOn = optionalDate(body.endsOn, 'period end')
      if (!startsOn || !endsOn || endsOn < startsOn) invalid('invalid reporting period')
      const workspace = await readWorkspace(org.id)
      const sources = await readReportSources(org.id)
      const labels = new Map()
      for (const line of workspace.identities || []) {
        const [, label, , clerkUserId] = String(line).split('|')
        if (clerkUserId) labels.set(clerkUserId, label)
        if (label) labels.set(label, label)
      }
      const roomNames = [...new Set((workspace.rooms || []).map((line) => String(line).split('|')[1]).filter(Boolean))]
      const report = projectClientReport({
        startsOn,
        endsOn,
        includeHours: true,
        freshness: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
        currentScope: roomNames.filter((name) => name === 'Digital Room'),
        sessions: sources.sessions.map((line) => {
          const [person, room, startsAt, endsAt, actualStartsAt, actualEndsAt, state] = String(line).split('|')
          return {
            displayName: publicStaffName(person, labels),
            room: room || 'Room',
            startsAt,
            endsAt,
            actualStartsAt: actualStartsAt || null,
            actualEndsAt: actualEndsAt || null,
            state,
          }
        }),
        attendance: sources.attendance.map((line) => {
          const [room, startsAt, endsAt, entries, basis, status, lineage, sourceKey] = String(line).split('|')
          return {
            room: room || 'Room',
            startsAt,
            endsAt: endsAt || null,
            entries: entries === '' ? null : Number(entries),
            basis: basis || 'unknown',
            status: status || 'final',
            lineage: lineage || sourceKey,
            sourceKey,
          }
        }),
        actualHours: sources.hours.map((line) => {
          const [person, activity, startedAt, endedAt] = String(line).split('|')
          return { displayName: publicStaffName(person, labels), activity, startedAt, endedAt }
        }),
        approvedHours: sources.hours.flatMap((line) => {
          const [person, activity, startedAt, endedAt, reviewState] = String(line).split('|')
          if (reviewState !== 'approved') return []
          return [{ displayName: publicStaffName(person, labels), activity, startedAt, endedAt, reviewState }]
        }),
        gaps: [],
      })
      const saved = await saveReportSnapshot({
        orgId: org.id,
        startsOn,
        endsOn,
        approvedBy: userId,
        payload: report,
      })
      await recordAudit(org.id, userId, `publish report ${startsOn} ${endsOn}`)
      return { status: 200, body: { snapshotId: saved.id, freshness: report.freshness, overview: report.overview } }
    }

    if (action === 'issue-report-link') {
      const startsOn = optionalDate(body.startsOn, 'period start')
      const endsOn = optionalDate(body.endsOn, 'period end')
      const expiresAt = assertTimestamp(body.expiresAt, 'expiry')
      const audience = String(body.audience || 'client').replace(/[^A-Za-z0-9_.: ()-]/g, '').slice(0, 80) || 'client'
      if (!startsOn || !endsOn || endsOn < startsOn) invalid('invalid reporting period')
      const token = mintReportToken()
      const saved = await issueReportGrant({
        orgId: org.id,
        tokenHash: hashReportToken(token),
        audience,
        startsOn,
        endsOn,
        includeHours: body.includeHours === true,
        expiresAt,
        createdBy: userId,
      })
      await recordAudit(org.id, userId, `issue report link ${saved.id}`)
      return {
        status: 201,
        body: { grantId: saved.id, expiresAt, accessPath: issuedReportAccessPath(token) },
      }
    }

    if (action === 'revoke-report-link') {
      const saved = await revokeReportGrant({ orgId: org.id, grantId: assertUuid(body.grantId, 'grant') })
      if (!saved.id) return fail(404, 'Report link not found')
      await recordAudit(org.id, userId, `revoke report link ${saved.id}`)
      return { status: 200, body: { grantId: saved.id, revoked: true } }
    }

    return fail(400, 'Unknown action')
    })
  } catch (error) {
    return respond(error)
  }
}
