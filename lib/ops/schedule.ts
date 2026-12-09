export type AvailabilityState = 'unknown' | 'tentative' | 'confirmed' | 'unavailable'

export type AssignmentState =
  | 'proposed'
  | 'accepted'
  | 'approved'
  | 'published'
  | 'completed'
  | 'declined'
  | 'cancelled'
  | 'replaced'

export type AvailabilityRule = {
  weekday: number | null
  onDate: string | null
  startsAt: string | null
  endsAt: string | null
  state: AvailabilityState
}

export type AvailabilityException = {
  startsOn: string
  endsOn: string
  state: AvailabilityState
}

export type Assignment = {
  id: string
  clerkUserId: string
  startsAt: string
  endsAt: string
  state: AssignmentState
  revision: number
}

const ACTIVE = new Set<AssignmentState>(['accepted', 'approved', 'published', 'completed'])

export function hoursBetween(startsAt: string, endsAt: string): number {
  const start = Date.parse(startsAt)
  const end = Date.parse(endsAt)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return (end - start) / 36e5
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

export function dateInRange(date: string, startsOn: string, endsOn: string): boolean {
  return date >= startsOn && date <= endsOn
}

export function effectiveAvailability(
  date: string,
  rules: AvailabilityRule[],
  exceptions: AvailabilityException[],
  closures: { startsOn: string; endsOn: string }[] = []
): AvailabilityState {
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

export function overlapping(left: Assignment, right: Assignment): boolean {
  return left.startsAt < right.endsAt && right.startsAt < left.endsAt
}

export function conflictIds(assignments: Assignment[]): string[] {
  const active = assignments.filter((item) => ACTIVE.has(item.state))
  const ids = new Set<string>()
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

export function coverageHours(assignments: Assignment[], requiredHours: number) {
  const acceptedHours = assignments
    .filter((item) => ACTIVE.has(item.state))
    .reduce((sum, item) => sum + hoursBetween(item.startsAt, item.endsAt), 0)
  const approvedHours = assignments
    .filter((item) => item.state === 'approved' || item.state === 'published' || item.state === 'completed')
    .reduce((sum, item) => sum + hoursBetween(item.startsAt, item.endsAt), 0)
  return {
    requiredHours,
    acceptedHours,
    approvedHours,
    gapHours: Math.max(0, requiredHours - acceptedHours),
  }
}

export type ActionItem = { key: string; label: string }

export function deriveActions(input: {
  expectedPeople: number
  submittedPeople: number
  assignments: Assignment[]
  uncoveredDates: string[]
}): ActionItem[] {
  const actions: ActionItem[] = []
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

export function planImport(
  existingKeys: string[],
  rows: { sourceKey: string; identity: string | null }[]
) {
  const known = new Set(existingKeys)
  const seen = new Set<string>()
  const insert: string[] = []
  const duplicate: string[] = []
  const unresolved: string[] = []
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
