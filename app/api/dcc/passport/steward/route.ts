import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import {
  PRIVATE_HEADERS,
  PassportAccessError,
  listStewardReviewQueue,
} from '@/lib/dcc/passport/store'

export const dynamic = 'force-dynamic'

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS })
}

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) return json({ error: 'sign_in_required' }, 401)
    const tenant = request.nextUrl.searchParams.get('tenant') === 'lab' ? 'lab' : 'dcc'
    const queue = await listStewardReviewQueue(userId, tenant)
    return json({ queue }, 200)
  } catch (error) {
    if (error instanceof PassportAccessError) return json({ error: error.code }, error.status)
    return json({ error: 'request_unavailable' }, 503)
  }
}
