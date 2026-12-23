import { auth } from '@clerk/nextjs/server'
import { getSupabaseAdmin } from '@/lib/supabase'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { isUuid } from '@/lib/security/booking-response'

export async function requireWorkshopStaff(workshopId: string | null | undefined) {
  const { userId } = await auth()
  if (!userId) return { ok: false as const, status: 401, error: 'Sign in required' }
  if (!isUuid(workshopId)) {
    return { ok: false as const, status: 400, error: 'A valid workshop ID is required' }
  }

  const db = getSupabaseAdmin()
  const { data: workshop, error } = await db
    .from('workshops')
    .select('id, organization_id')
    .eq('id', workshopId)
    .maybeSingle()

  if (error) return { ok: false as const, status: 503, error: 'Authorization unavailable' }
  if (!workshop?.organization_id) {
    return { ok: false as const, status: 404, error: 'Workshop not found' }
  }

  const access = await requireOrganizationStaff(workshop.organization_id)
  if (!access.ok) return access
  return { ...access, workshopId: workshop.id }
}
