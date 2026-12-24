import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const STAFF_ROLES = ['org_admin', 'super_admin', 'moderator', 'admin', 'manager', 'owner'];

async function membershipsFor(clerkUserId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('org_memberships')
    .select('role, org_id, is_active')
    .eq('clerk_user_id', clerkUserId)
    .eq('is_active', true);
  if (error) return { error, memberships: [] as Array<{ role: string; org_id: string }> };
  return { error: null, memberships: data || [] };
}

function canAccessTarget(
  currentUserId: string,
  targetUserId: string,
  requesterMemberships: Array<{ role: string; org_id: string }>,
  targetMemberships: Array<{ role: string; org_id: string }>
) {
  if (currentUserId === targetUserId) return true;
  if (requesterMemberships.some((membership) => membership.role === 'super_admin')) return true;
  const targetOrgs = new Set(targetMemberships.map((membership) => membership.org_id));
  return requesterMemberships.some(
    (membership) => STAFF_ROLES.includes(membership.role) && targetOrgs.has(membership.org_id)
  );
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId: currentUserId } = await auth();
    if (!currentUserId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { userId } = await params;
    const requester = await membershipsFor(currentUserId);
    if (requester.error) {
      return NextResponse.json({ error: 'Authorization unavailable' }, { status: 503 });
    }

    const supabase = getSupabaseAdmin();
    const { data: targetUserMembership, error: userError } = await supabase
      .from('org_memberships')
      .select(`
        id,
        clerk_user_id,
        role,
        org_id,
        joined_at,
        organizations (
          id,
          name,
          slug
        )
      `)
      .eq('clerk_user_id', userId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    if (userError || !targetUserMembership) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const target = await membershipsFor(userId);
    if (target.error) {
      return NextResponse.json({ error: 'Authorization unavailable' }, { status: 503 });
    }

    if (!canAccessTarget(currentUserId, userId, requester.memberships, target.memberships)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    return NextResponse.json({
      user: targetUserMembership
    });
  } catch (error) {
    console.error('Error in user profile API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId: currentUserId } = await auth();
    if (!currentUserId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { userId } = await params;
    const updates = await request.json();
    const role = updates?.role;
    if (typeof role !== 'string' || !role) {
      return NextResponse.json({ error: 'Role is required' }, { status: 400 });
    }

    const requester = await membershipsFor(currentUserId);
    if (requester.error) {
      return NextResponse.json({ error: 'Authorization unavailable' }, { status: 503 });
    }

    const supabase = getSupabaseAdmin();
    const { data: targetUserMembership, error: userError } = await supabase
      .from('org_memberships')
      .select('id, org_id, role')
      .eq('clerk_user_id', userId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    if (userError || !targetUserMembership) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const isSuperAdmin = requester.memberships.some((membership) => membership.role === 'super_admin');
    const isOrgAdmin = requester.memberships.some(
      (membership) => ['org_admin', 'admin', 'owner'].includes(membership.role) && membership.org_id === targetUserMembership.org_id
    );
    if (!isSuperAdmin && !isOrgAdmin) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const { data: updatedMembership, error: updateError } = await supabase
      .from('org_memberships')
      .update({ role })
      .eq('id', targetUserMembership.id)
      .select(`
        id,
        clerk_user_id,
        role,
        org_id,
        joined_at,
        organizations (
          id,
          name,
          slug
        )
      `)
      .single();

    if (updateError) {
      console.error('Error updating user membership:', updateError);
      return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
    }

    return NextResponse.json({
      user: updatedMembership
    });
  } catch (error) {
    console.error('Error in user update API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
