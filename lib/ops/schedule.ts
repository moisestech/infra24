import {
  refusesShorterAcceptedEnd as refusesShorterAcceptedEndCore,
  conflictIds as conflictIdsCore,
  coverageHours as coverageHoursCore,
  dateInRange as dateInRangeCore,
  deriveActions as deriveActionsCore,
  effectiveAvailability as effectiveAvailabilityCore,
  hoursBetween as hoursBetweenCore,
  overlapping as overlappingCore,
  planImport as planImportCore,
  weekdayOf as weekdayOfCore,
  withActiveIdentities as withActiveIdentitiesCore,
} from './schedule-core.mjs'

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

export type ActionItem = { key: string; label: string }

export type Coverage = {
  requiredHours: number
  acceptedHours: number
  approvedHours: number
  proposedHours: number
  scheduledHours: number
  gapHours: number
}

export function refusesShorterAcceptedEnd(state: string, currentEnd: string, nextEnd: string): boolean {
  return refusesShorterAcceptedEndCore(state, currentEnd, nextEnd)
}

export function hoursBetween(startsAt: string, endsAt: string): number {
  return hoursBetweenCore(startsAt, endsAt)
}

export function weekdayOf(date: string): number {
  return weekdayOfCore(date)
}

export function dateInRange(date: string, startsOn: string, endsOn: string): boolean {
  return dateInRangeCore(date, startsOn, endsOn)
}

export function effectiveAvailability(
  date: string,
  rules: AvailabilityRule[],
  exceptions: AvailabilityException[],
  closures: { startsOn: string; endsOn: string }[] = []
): AvailabilityState {
  return effectiveAvailabilityCore(date, rules, exceptions, closures)
}

export function overlapping(left: Assignment, right: Assignment): boolean {
  return overlappingCore(left, right)
}

export function conflictIds(assignments: Assignment[]): string[] {
  return conflictIdsCore(assignments)
}

export function coverageHours(assignments: Assignment[], requiredHours: number): Coverage {
  return coverageHoursCore(assignments, requiredHours)
}

export function deriveActions(input: {
  expectedPeople: number
  submittedPeople: number
  assignments: Assignment[]
  uncoveredDates: string[]
}): ActionItem[] {
  return deriveActionsCore(input)
}

export function planImport(
  existingKeys: string[],
  rows: { sourceKey: string; identity: string | null }[]
) {
  return planImportCore(existingKeys, rows)
}

export function withActiveIdentities<T extends { identity: string | null }>(activeIds: string[], rows: T[]): T[] {
  return withActiveIdentitiesCore(activeIds, rows)
}
