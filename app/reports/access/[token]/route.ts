import { NextRequest, NextResponse } from 'next/server'
import { openReportGrant } from '@/lib/ops/report-session.mjs'
import { noteReportFailure, reportExchangeLimited } from '@/lib/ops/report-access.mjs'

export const dynamic = 'force-dynamic'

function visitorKey(request: NextRequest) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
}

function privateHeaders(response: NextResponse) {
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  response.headers.set('X-Robots-Tag', 'noindex')
  return response
}

export async function GET(request: NextRequest, { params }: { params: { token: string } }) {
  const key = visitorKey(request)
  if (reportExchangeLimited(key)) {
    return privateHeaders(new NextResponse(null, { status: 429 }))
  }

  const view = new URL('/reports/view', request.url)
  let opened: { decision: string; grant: { id: string; expiresAt: string } | null } = { decision: 'missing', grant: null }
  try {
    opened = await openReportGrant(params.token)
  } catch {
    opened = { decision: 'missing', grant: null }
  }

  if (opened.decision !== 'ok' || !opened.grant) {
    noteReportFailure(key)
    const denied = privateHeaders(NextResponse.redirect(view))
    denied.cookies.set({
      name: 'ops_report',
      value: '',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/reports',
      expires: new Date(0),
    })
    return denied
  }

  const response = privateHeaders(NextResponse.redirect(view))
  const expires = new Date(opened.grant.expiresAt)
  response.cookies.set({
    name: 'ops_report',
    value: opened.grant.id,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/reports',
    expires: Number.isNaN(expires.getTime()) ? undefined : expires,
  })
  return response
}
