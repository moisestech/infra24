import { NextRequest, NextResponse } from 'next/server'
import {
  PRIVATE_HEADERS,
  PassportAccessError,
  memberPassportContext,
  ownerPassportContext,
  requestOwnerPublication,
  requireOwnerMutationOrigin,
  withdrawOwnerPassport,
} from '@/lib/dcc/passport/store'
import { requestPublicPassportSchema } from '@/lib/dcc/passport/schema'

export const dynamic = 'force-dynamic'

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS })
}

function failure(error: unknown) {
  if (error instanceof PassportAccessError) return json({ error: error.code }, error.status)
  return json({ error: 'request_unavailable' }, 503)
}

export async function POST(request: NextRequest) {
  try {
    requireOwnerMutationOrigin(request)
    const { binding } = await memberPassportContext()
    const payload: unknown = await request.json()
    const parsed = requestPublicPassportSchema.safeParse(payload)
    if (!parsed.success) return json({ error: 'invalid_publication_request' }, 400)
    const requested = await requestOwnerPublication(binding, parsed.data.revision, parsed.data.disclosureVersion)
    return json({ ...requested, currentlyPublic: false }, 200)
  } catch (error) {
    return failure(error)
  }
}

export async function DELETE(request: NextRequest) {
  try {
    requireOwnerMutationOrigin(request)
    const { binding } = await ownerPassportContext()
    const withdrawn = await withdrawOwnerPassport(binding)
    return json(withdrawn, 200)
  } catch (error) {
    return failure(error)
  }
}
