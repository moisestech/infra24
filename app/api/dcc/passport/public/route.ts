import { NextResponse } from 'next/server'
import {
  PRIVATE_HEADERS,
  PassportAccessError,
  listPublicProfiles,
} from '@/lib/dcc/passport/store'

export const dynamic = 'force-dynamic'

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS })
}

export async function GET() {
  try {
    const profiles = await listPublicProfiles()
    return json({ profiles }, 200)
  } catch (error) {
    if (error instanceof PassportAccessError) return json({ error: error.code }, error.status)
    return json({ error: 'request_unavailable' }, 503)
  }
}
