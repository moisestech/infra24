import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { reportCsv } from '@/lib/ops/client-report.mjs'
import { loadClientReport } from '@/lib/ops/report-session.mjs'

export const dynamic = 'force-dynamic'

function unavailable() {
  const response = new NextResponse(null, { status: 404 })
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  response.headers.set('X-Robots-Tag', 'noindex')
  return response
}

export async function GET() {
  const cookieStore = await cookies()
  const grantId = cookieStore.get('ops_report')?.value || ''
  let loaded: { decision: string; report: Parameters<typeof reportCsv>[0] | null } = { decision: 'missing', report: null }
  try {
    loaded = await loadClientReport(grantId)
  } catch {
    return unavailable()
  }
  if (loaded.decision !== 'ok' || !loaded.report) return unavailable()
  const response = new NextResponse(reportCsv(loaded.report), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="client-report.csv"',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex',
    },
  })
  return response
}
