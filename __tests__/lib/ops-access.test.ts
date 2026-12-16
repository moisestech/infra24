import { sslForMode } from '../../lib/ops/database-ssl'
import {
  canEditInstitutionalSchedule,
  canReviewInstitutionalReports,
  institutionalRoleFromMembership,
} from '../../lib/ops/access'

test('maps membership roles to tenant institutional roles', () => {
  expect(institutionalRoleFromMembership('coordinator')).toBe('coordinator')
  expect(institutionalRoleFromMembership('org_admin')).toBeNull()
  expect(institutionalRoleFromMembership('super_admin')).toBeNull()
  expect(institutionalRoleFromMembership('moderator')).toBeNull()
  expect(institutionalRoleFromMembership('guest')).toBeNull()
  expect(institutionalRoleFromMembership('viewer')).toBe('reviewer')
  expect(institutionalRoleFromMembership('resident')).toBe('fellow')
  expect(institutionalRoleFromMembership('owner')).toBeNull()
  expect(institutionalRoleFromMembership(null)).toBeNull()
})

test('verifies the hosted certificate chain', () => {
  expect(sslForMode('hosted')).toEqual({ rejectUnauthorized: true })
  expect(sslForMode('local')).toBe(false)
})

test('keeps schedule edits with coordinators and reports with reviewers', () => {
  expect(canEditInstitutionalSchedule('coordinator')).toBe(true)
  expect(canEditInstitutionalSchedule('reviewer')).toBe(false)
  expect(canEditInstitutionalSchedule('fellow')).toBe(false)
  expect(canReviewInstitutionalReports('reviewer')).toBe(true)
  expect(canReviewInstitutionalReports('fellow')).toBe(false)
})
