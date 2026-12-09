import {
  canEditInstitutionalSchedule,
  canReviewInstitutionalReports,
  institutionalRoleFromMembership,
} from '../../lib/ops/access'

test('maps membership roles to tenant institutional roles', () => {
  expect(institutionalRoleFromMembership('org_admin')).toBe('coordinator')
  expect(institutionalRoleFromMembership('viewer')).toBe('reviewer')
  expect(institutionalRoleFromMembership('resident')).toBe('fellow')
  expect(institutionalRoleFromMembership('owner')).toBeNull()
  expect(institutionalRoleFromMembership(null)).toBeNull()
})

test('keeps schedule edits with coordinators and reports with reviewers', () => {
  expect(canEditInstitutionalSchedule('coordinator')).toBe(true)
  expect(canEditInstitutionalSchedule('reviewer')).toBe(false)
  expect(canEditInstitutionalSchedule('fellow')).toBe(false)
  expect(canReviewInstitutionalReports('reviewer')).toBe(true)
  expect(canReviewInstitutionalReports('fellow')).toBe(false)
})
