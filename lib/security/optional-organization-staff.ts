import { auth } from '@clerk/nextjs/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'

export async function optionalOrganizationStaff(orgId: string | null | undefined) {
  const { userId } = await auth()
  if (!userId) return { ok: false as const }
  const access = await requireOrganizationStaff(orgId)
  return access.ok ? access : { ok: false as const }
}
