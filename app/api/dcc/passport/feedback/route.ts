import { NextRequest, NextResponse } from 'next/server'
import { passportFeedbackSchema } from '@/lib/dcc/passport/feedback'
import {
  PRIVATE_HEADERS,
  PassportAccessError,
  memberPassportContext,
  readMemberFeedback,
  requireOwnerMutationOrigin,
  saveMemberFeedback,
} from '@/lib/dcc/passport/store'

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
    const feedback = await readMemberFeedback(binding)
    return json({ feedback, durable: true, persistence: 'server' }, 200)
  } catch (error) {
    return failure(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    requireOwnerMutationOrigin(request)
    const { binding, tenant } = await memberPassportContext()

    let payload: unknown
    try {
      payload = await request.json()
    } catch {
      return json({ error: 'invalid_json' }, 400)
    }

    const parsed = passportFeedbackSchema.safeParse(payload)
    if (!parsed.success) return json({ error: 'invalid_feedback' }, 400)

    const id = await saveMemberFeedback(binding, tenant, {
      ease: parsed.data.ease,
      relevance: parsed.data.relevance,
      useful: parsed.data.useful,
      confusing: parsed.data.confusing,
      returnReason: parsed.data.returnReason,
      context: parsed.data.context,
      releaseVersion: parsed.data.releaseVersion,
    })

    return json({
      accepted: true,
      id,
      persistence: 'server',
      durable: true,
    }, 200)
  } catch (error) {
    return failure(error)
  }
}
