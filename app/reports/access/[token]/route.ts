import { NextRequest, NextResponse } from 'next/server'
import {
  applyPrivateReportHeaders,
  clearReportCookie,
} from '@/lib/ops/report-cookie.mjs'

export const dynamic = 'force-dynamic'

function failClosed() {
  const response = applyPrivateReportHeaders(new NextResponse(null, { status: 404 }))
  return clearReportCookie(response)
}

export async function GET(_request: NextRequest, _context: { params: Promise<{ token: string }> }) {
  return failClosed()
}

export async function POST(_request: NextRequest, _context: { params: Promise<{ token: string }> }) {
  return failClosed()
}
