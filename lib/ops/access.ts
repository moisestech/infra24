import {
  authorizeMutation as authorizeMutationCore,
  canEditInstitutionalSchedule as canEditInstitutionalScheduleCore,
  canEditOwnAvailability as canEditOwnAvailabilityCore,
  canReviewInstitutionalReports as canReviewInstitutionalReportsCore,
  institutionalRoleFromMembership as institutionalRoleFromMembershipCore,
} from './access-core.mjs'

export type InstitutionalRole = 'coordinator' | 'reviewer' | 'fellow'

export function institutionalRoleFromMembership(role: string | null | undefined): InstitutionalRole | null {
  return institutionalRoleFromMembershipCore(role)
}

export function canEditInstitutionalSchedule(role: InstitutionalRole | null): boolean {
  return canEditInstitutionalScheduleCore(role)
}

export function canReviewInstitutionalReports(role: InstitutionalRole | null): boolean {
  return canReviewInstitutionalReportsCore(role)
}

export function canEditOwnAvailability(role: InstitutionalRole | null): boolean {
  return canEditOwnAvailabilityCore(role)
}

export function authorizeMutation(
  role: InstitutionalRole | null,
  action: 'read' | 'edit-schedule' | 'publish' | 'edit-availability',
  actorId: string,
  subjectId: string
): boolean {
  return authorizeMutationCore(role, action, actorId, subjectId)
}
