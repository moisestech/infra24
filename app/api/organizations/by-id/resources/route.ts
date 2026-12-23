import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { organizationIdFromRequest } from '@/lib/security/organization-id-from-request'
import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const PRIVATE = { 'Cache-Control': 'private, no-store' }

export async function GET(
  request: NextRequest,
  context: { params?: Promise<{ orgId: string }> | { orgId: string } } = {}
) {
  try {
    const orgId = await organizationIdFromRequest(request, context)
    const access = await requireOrganizationStaff(orgId)
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status, headers: PRIVATE })
    }

    const { data: resources, error } = await access.db
      .from('resources')
      .select('*')
      .eq('org_id', access.orgId)
      .eq('is_active', true)
      .order('title')

    if (error) {
      console.error('Error fetching resources:', error)
      return NextResponse.json({ error: 'Failed to fetch resources' }, { status: 500, headers: PRIVATE })
    }

    return NextResponse.json({ resources }, { headers: PRIVATE })
  } catch (error) {
    console.error('Error in resources API:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500, headers: PRIVATE })
  }
}

export async function POST(
  request: NextRequest,
  context: { params?: Promise<{ orgId: string }> | { orgId: string } } = {}
) {
  try {
    const orgId = await organizationIdFromRequest(request, context)
    const access = await requireOrganizationStaff(orgId)
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status, headers: PRIVATE })
    }

    const { title, description, type, capacity, is_bookable } = await request.json()
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      !['space', 'equipment', 'person', 'other'].includes(type) ||
      (capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1))
    ) {
      return NextResponse.json({ error: 'Invalid resource' }, { status: 400, headers: PRIVATE })
    }

    const { data: resource, error } = await access.db
      .from('resources')
      .insert({
        org_id: access.orgId,
        title: title.trim(),
        type,
        description: typeof description === 'string' ? description : '',
        capacity: capacity ?? 1,
        is_bookable: is_bookable === true,
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: 'Failed to create resource' }, { status: 500, headers: PRIVATE })
    }

    return NextResponse.json(resource, { status: 201, headers: PRIVATE })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500, headers: PRIVATE })
  }
}
