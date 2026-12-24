import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { OPS_BUILD } from '@/lib/ops/build-info'
import { handleOperations } from '@/lib/ops/operations-handler.mjs'

export const dynamic = 'force-dynamic'

async function respond(orgId: string, method: 'GET' | 'POST', body: unknown) {
  const { userId } = await auth()
  const result = await handleOperations({ userId, orgKey: orgId, method, body })
  return NextResponse.json({ ...result.body, build: OPS_BUILD }, { status: result.status })
}

export async function GET(_request: NextRequest, props: { params: Promise<{ orgId: string }> }) {
  const params = await props.params;
  return respond(params.orgId, 'GET', null)
}

export async function POST(request: NextRequest, props: { params: Promise<{ orgId: string }> }) {
  const params = await props.params;
  let body: unknown = {}
  try {
    body = await request.json()
  } catch {
    body = {}
  }
  return respond(params.orgId, 'POST', body)
}
