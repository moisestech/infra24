import { NextRequest, NextResponse } from 'next/server'
import { openReportGrant } from '@/lib/ops/report-session.mjs'
import { noteReportFailure, reportExchangeLimited } from '@/lib/ops/report-access.mjs'
import {
  applyPrivateReportHeaders,
  clearReportCookie,
  reportCookieOptions,
} from '@/lib/ops/report-cookie.mjs'

export const dynamic = 'force-dynamic'

function visitorKey(request: NextRequest) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
}

function denied(status = 403) {
  const response = applyPrivateReportHeaders(new NextResponse(null, { status }))
  return clearReportCookie(response)
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return denied(403)
  }

  const url = new URL(request.url)
  if (url.searchParams.has('token') || url.searchParams.has('access_token')) {
    return denied(404)
  }

  const key = visitorKey(request)
  if (reportExchangeLimited(key)) {
    return applyPrivateReportHeaders(new NextResponse(null, { status: 429 }))
  }

  let token = ''
  try {
    const payload = await request.json()
    token = typeof payload?.token === 'string' ? payload.token : ''
  } catch {
    token = ''
  }

  if (!token || token.length > 200) {
    noteReportFailure(key)
    return denied(403)
  }

  let opened: { decision: string; grant: { id: string; expiresAt: string } | null } = {
    decision: 'missing',
    grant: null,
  }
  try {
    opened = await openReportGrant(token)
  } catch {
    opened = { decision: 'missing', grant: null }
  }

  if (opened.decision !== 'ok' || !opened.grant) {
    noteReportFailure(key)
    return denied(403)
  }

  const response = applyPrivateReportHeaders(new NextResponse(null, { status: 204 }))
  const expires = new Date(opened.grant.expiresAt)
  response.cookies.set({
    ...reportCookieOptions(Number.isNaN(expires.getTime()) ? undefined : expires),
    value: opened.grant.id,
  })
  return response
}

export async function GET() {
  return denied(404)
}
