export type InstitutionalRole = 'coordinator' | 'reviewer' | 'fellow'

const COORDINATOR_ROLES = new Set([
  'coordinator',
  'org_admin',
  'super_admin',
  'admin',
  'manager',
  'moderator',
])

const REVIEWER_ROLES = new Set([...COORDINATOR_ROLES, 'reviewer', 'viewer'])

const FELLOW_ROLES = new Set([...REVIEWER_ROLES, 'fellow', 'member', 'resident'])

export function institutionalRoleFromMembership(role: string | null | undefined): InstitutionalRole | null {
  if (!role) return null
  if (COORDINATOR_ROLES.has(role)) return 'coordinator'
  if (REVIEWER_ROLES.has(role)) return 'reviewer'
  if (FELLOW_ROLES.has(role)) return 'fellow'
  return null
}

export function canEditInstitutionalSchedule(role: InstitutionalRole | null): boolean {
  return role === 'coordinator'
}

export function canReviewInstitutionalReports(role: InstitutionalRole | null): boolean {
  return role === 'coordinator' || role === 'reviewer'
}

export function canEditOwnAvailability(role: InstitutionalRole | null): boolean {
  return role === 'coordinator' || role === 'fellow'
}

export function authorizeMutation(
  role: InstitutionalRole | null,
  action: 'read' | 'edit-schedule' | 'publish' | 'edit-availability',
  actorId: string,
  subjectId: string
): boolean {
  if (!role) return false
  if (action === 'read') return true
  if (action === 'edit-schedule' || action === 'publish') return role === 'coordinator'
  if (action === 'edit-availability') {
    if (role === 'coordinator') return true
    return role === 'fellow' && actorId === subjectId
  }
  return false
}
