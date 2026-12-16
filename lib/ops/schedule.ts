import {
  refusesShorterAcceptedEnd as refusesShorterAcceptedEndCore,
  assessInstitution as assessInstitutionCore,
  backupStaff as backupStaffCore,
  conflictIds as conflictIdsCore,
  coverageHours as coverageHoursCore,
  coverageSweep as coverageSweepCore,
  dateInRange as dateInRangeCore,
  deriveActions as deriveActionsCore,
  effectiveAvailability as effectiveAvailabilityCore,
  approvedHoursReport as approvedHoursReportCore,
  currentFellow as currentFellowCore,
  netAttendance as netAttendanceCore,
  weeklyReport as weeklyReportCore,
  hoursBetween as hoursBetweenCore,
  serviceDateOf as serviceDateOfCore,
  nextHandoff as nextHandoffCore,
  overlapping as overlappingCore,
  planImport as planImportCore,
  weekdayOf as weekdayOfCore,
  withActiveIdentities as withActiveIdentitiesCore,
} from './schedule-core.mjs'

export type AvailabilityState = 'unknown' | 'tentative' | 'confirmed' | 'unavailable'

export type AssignmentState =
  | 'available'
  | 'proposed'
  | 'accepted'
  | 'approved'
  | 'published'
  | 'completed'
  | 'declined'
  | 'cancelled'
  | 'replaced'
  | 'disputed'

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
  staffId?: string
  staffLabel?: string
  coverageAreaId?: string
  roomId?: string
  startsAt: string
  endsAt: string
  state: AssignmentState
  revision: number
}

export type ActionItem = { key: string; label: string }

export type Coverage = {
  requiredHours: number
  coveredHours: number
  uncoveredHours: number
  acceptedHours: number
  approvedHours: number
  proposedHours: number
  scheduledHours: number
  gapHours: number
  gaps: { startsAt: string; endsAt: string }[]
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

export function coverageSweep(input: {
  serviceDate: string
  opensAt: string
  closesAt: string
  timeZone?: string
  requiredStaff?: number
  assignments?: Assignment[]
}): Coverage {
  return coverageSweepCore(input)
}

export function assessInstitution(input: Record<string, unknown>) {
  return assessInstitutionCore(input)
}

export function backupStaff(input: {
  serviceDate: string
  submissions?: { staffId?: string; clerkUserId?: string; rules?: AvailabilityRule[]; exceptions?: AvailabilityException[] }[]
  assignments?: Assignment[]
  closures?: { startsOn: string; endsOn: string }[]
}): string[] {
  return backupStaffCore(input)
}

export function nextHandoff(blocks: { kind: string; startsAt: string; endsAt: string; staffId: string }[]) {
  return nextHandoffCore(blocks)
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

export function serviceDateOf(iso: string, timeZone?: string) {
  return serviceDateOfCore(iso, timeZone)
}

export function currentFellow(blocks: { kind: string; startsAt: string; endsAt: string; label?: string }[], nowIso: string) {
  return currentFellowCore(blocks, nowIso)
}

export function netAttendance(events: { id: string; entries: number; reversesEventId?: string | null }[]) {
  return netAttendanceCore(events)
}

export function weeklyReport(input: Record<string, unknown>) {
  return weeklyReportCore(input)
}

export function approvedHoursReport(
  records: { reviewState?: string; startedAt: string; endedAt: string; staffLabel?: string; clerkUserId?: string; staffId?: string; activity?: string }[],
  startsOn: string,
  endsOn: string,
  timeZone?: string
) {
  return approvedHoursReportCore(records, startsOn, endsOn, timeZone)
}
