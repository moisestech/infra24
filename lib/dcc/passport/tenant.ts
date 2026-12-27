export type PassportTenant = 'dcc' | 'lab'
export type PassportEnrollmentPolicy = 'open' | 'deny'

const TENANT_POLICY: Record<PassportTenant, PassportEnrollmentPolicy> = {
  dcc: 'open',
  lab: 'deny',
}

export function resolvePassportTenant(raw: string | null | undefined): PassportTenant {
  if (raw == null || raw === '' || raw === 'dcc') return 'dcc'
  if (raw === 'lab') return 'lab'
  throw Object.assign(new Error('invalid_tenant'), { status: 400, code: 'invalid_tenant' })
}

export function passportEnrollmentPolicy(tenant: PassportTenant): PassportEnrollmentPolicy {
  return TENANT_POLICY[tenant] ?? 'deny'
}

export function tenantSelectionCreatesMembership(_tenant: PassportTenant): boolean {
  return false
}
