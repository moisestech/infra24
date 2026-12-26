import { NextRequest, NextResponse } from 'next/server'
import {
  PRIVATE_HEADERS,
  PassportAccessError,
  memberPassportContext,
  readOwnerPassport,
  requireOwnerMutationOrigin,
  saveOwnerPassport,
} from '@/lib/dcc/passport/store'
import { ownerPassportSaveSchema } from '@/lib/dcc/passport/schema'

export const dynamic = 'force-dynamic'

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS })
}

function failure(error: unknown) {
  if (error instanceof PassportAccessError) return json({ error: error.code }, error.status)
  return json({ error: 'request_unavailable' }, 503)
}

export async function GET() {
  try {
    const { binding } = await memberPassportContext()
    const profile = await readOwnerPassport(binding)
    return json({
      membership: binding.state,
      profile,
      persistence: 'server',
      durable: true,
    }, 200)
  } catch (error) {
    return failure(error)
  }
}

export async function PATCH(request: NextRequest) {
  try {
    requireOwnerMutationOrigin(request)
    const { binding } = await memberPassportContext()
    if (Number(request.headers.get('content-length') || '0') > 16000) {
      return json({ error: 'too_large' }, 413)
    }
    const raw = await request.text()
    if (raw.length > 16000) return json({ error: 'too_large' }, 413)
    let payload: unknown
    try { payload = JSON.parse(raw) } catch { return json({ error: 'invalid_json' }, 400) }
    const parsed = ownerPassportSaveSchema.safeParse(payload)
    if (!parsed.success) return json({ error: 'invalid_profile' }, 400)
    const saved = await saveOwnerPassport(binding, parsed.data)
    const profile = await readOwnerPassport(binding)
    return json({ ...saved, profile, persistence: 'server', durable: true }, 200)
  } catch (error) {
    return failure(error)
  }
}
