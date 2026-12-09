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

export function institutionalRoleFromMembership(role) {
  if (!role) return null
  if (COORDINATOR_ROLES.has(role)) return 'coordinator'
  if (REVIEWER_ROLES.has(role)) return 'reviewer'
  if (FELLOW_ROLES.has(role)) return 'fellow'
  return null
}

export function canEditInstitutionalSchedule(role) {
  return role === 'coordinator'
}

export function canReviewInstitutionalReports(role) {
  return role === 'coordinator' || role === 'reviewer'
}

export function canEditOwnAvailability(role) {
  return role === 'coordinator' || role === 'fellow'
}

export function authorizeMutation(role, action, actorId, subjectId) {
  if (!role) return false
  if (action === 'read') return true
  if (action === 'edit-schedule' || action === 'publish') return role === 'coordinator'
  if (action === 'edit-availability') {
    if (role === 'coordinator') return true
    return role === 'fellow' && actorId === subjectId
  }
  return false
}
