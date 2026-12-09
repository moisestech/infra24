import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { authorizeMutation, institutionalRoleFromMembership } from '@/lib/ops/access'
import { OPS_BUILD } from '@/lib/ops/build-info'
import { createAvailability, membership, proposeAssignment } from '@/lib/ops/local-store.mjs'

export const dynamic = 'force-dynamic'

async function actorId() {
  const { userId } = await auth()
  return userId
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { orgId: string } }
) {
  const userId = await actorId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const record = membership(params.orgId, userId)
    if (!record?.active) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    const role = institutionalRoleFromMembership(record.role)
    if (!authorizeMutation(role, 'read', userId, userId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    return NextResponse.json({ role, organizationId: params.orgId, build: OPS_BUILD })
  } catch {
    return NextResponse.json({ error: 'Local operations database is unavailable' }, { status: 503 })
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { orgId: string } }
) {
  const userId = await actorId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let record
  try {
    record = membership(params.orgId, userId)
  } catch {
    return NextResponse.json({ error: 'Local operations database is unavailable' }, { status: 503 })
  }
  if (!record?.active) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const role = institutionalRoleFromMembership(record.role)
  const body = await request.json()
  const action = body.action === 'availability' ? 'edit-availability' : 'edit-schedule'
  const subjectId = String(body.subjectId || userId)
  if (!authorizeMutation(role, action, userId, subjectId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (action === 'edit-availability') {
    const saved = createAvailability({
      orgId: params.orgId,
      actorId: userId,
      subjectId,
      sourceKey: String(body.sourceKey || ''),
      weekday: body.weekday == null ? null : Number(body.weekday),
      state: 'confirmed',
    })
    return NextResponse.json(saved, { status: saved.inserted ? 201 : 200 })
  }
  const saved = proposeAssignment({
    orgId: params.orgId,
    roomId: String(body.roomId || ''),
    subjectId,
    startsAt: String(body.startsAt || ''),
    endsAt: String(body.endsAt || ''),
  })
  return NextResponse.json(saved, { status: 201 })
}
