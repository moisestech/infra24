const ACTIVE = new Set(['accepted', 'approved', 'published', 'completed'])
const LOCKED_HOURS = new Set(['accepted', 'approved', 'published'])

export function refusesShorterAcceptedEnd(state, currentEnd, nextEnd) {
  return LOCKED_HOURS.has(state) && String(nextEnd) < String(currentEnd)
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
  const active = assignments.filter((item) => ACTIVE.has(item.state))
  const ids = new Set()
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      if (overlapping(active[i], active[j])) {
        ids.add(active[i].id)
        ids.add(active[j].id)
      }
    }
  }
  return [...ids]
}

export function coverageHours(assignments, requiredHours) {
  const acceptedHours = assignments
    .filter((item) => ACTIVE.has(item.state))
    .reduce((sum, item) => sum + hoursBetween(item.startsAt, item.endsAt), 0)
  const approvedHours = assignments
    .filter((item) => item.state === 'approved' || item.state === 'published' || item.state === 'completed')
    .reduce((sum, item) => sum + hoursBetween(item.startsAt, item.endsAt), 0)
  const proposedHours = assignments
    .filter((item) => item.state === 'proposed')
    .reduce((sum, item) => sum + hoursBetween(item.startsAt, item.endsAt), 0)
  return {
    requiredHours,
    acceptedHours,
    approvedHours,
    proposedHours,
    scheduledHours: acceptedHours + proposedHours,
    gapHours: Math.max(0, requiredHours - acceptedHours),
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
