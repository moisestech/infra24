import { NextResponse } from 'next/server'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { orgIdFromSearchParams, PRIVATE_NO_STORE } from '@/lib/security/booking-response'

export function staffJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: PRIVATE_NO_STORE })
}

export function staffError(message: string, status: number) {
  return staffJson({ error: message }, status)
}

export async function requireStaffFromRequest(request: Request, orgId?: string | null) {
  const resolved = orgId || orgIdFromSearchParams(new URL(request.url).searchParams)
  const access = await requireOrganizationStaff(resolved)
  if (!access.ok) {
    return { ok: false as const, response: staffError(access.error, access.status) }
  }
  return { ok: true as const, access }
}
