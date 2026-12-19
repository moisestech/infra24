export function institutionalRoleFromMembership(role) {
  if (role === 'coordinator') return 'coordinator'
  if (role === 'reviewer' || role === 'viewer') return 'reviewer'
  if (role === 'fellow' || role === 'member' || role === 'resident') return 'fellow'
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
