import { NextRequest, NextResponse } from 'next/server'
import {
  PRIVATE_HEADERS,
  PassportAccessError,
  listMembersVisibleProfiles,
  memberDirectoryContext,
  requestPassportTenant,
} from '@/lib/dcc/passport/store'

export const dynamic = 'force-dynamic'

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS })
}

export async function GET(request: NextRequest) {
  try {
    const tenant = requestPassportTenant(request)
    const { binding } = await memberDirectoryContext(tenant)
    const profiles = await listMembersVisibleProfiles(binding, tenant)
    return json({ profiles }, 200)
  } catch (error) {
    if (error instanceof PassportAccessError) return json({ error: error.code }, error.status)
    return json({ error: 'request_unavailable' }, 503)
  }
}
