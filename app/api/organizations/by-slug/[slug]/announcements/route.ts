import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { createClient } from '@supabase/supabase-js';
import { getValidatedAnnouncementRedirectTarget } from '@/lib/announcements/scan-target';
import { enrichAnnouncementsPeople } from '@/lib/enrich-people-data';
import { optionalOrganizationStaff } from '@/lib/security/optional-organization-staff';
import { PUBLIC_ANNOUNCEMENT_SELECT, toPublicAnnouncement } from '@/lib/security/public-announcement';

export const dynamic = 'force-dynamic';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    if (!slug) {
      return NextResponse.json({ error: 'Organization slug is required' }, { status: 400 });
    }

    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, slug')
      .eq('slug', slug)
      .maybeSingle();

    if (orgError) {
      console.error('Error loading organization for announcements:', orgError);
      return NextResponse.json({ error: 'Failed to fetch announcements' }, { status: 500 });
    }

    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    let query = supabase
      .from('announcements')
      .select(PUBLIC_ANNOUNCEMENT_SELECT)
      .eq('org_id', organization.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    const staff = await optionalOrganizationStaff(organization.id);
    if (!staff.ok) {
      query = query.in('visibility', ['public', 'both']);
    }

    const { data: announcements, error: announcementsError } = await query;

    if (announcementsError) {
      console.error('Error fetching announcements:', announcementsError);
      return NextResponse.json({ error: 'Failed to fetch announcements' }, { status: 500 });
    }

    const visibleAnnouncements = staff.ok
      ? (announcements || []).map((announcement) => ({
          ...announcement,
          content: (announcement as { body?: string | null }).body || null,
        }))
      : (announcements || []).map((announcement) => toPublicAnnouncement(announcement));

    const enrichedAnnouncements = await enrichAnnouncementsPeople(visibleAnnouncements, organization);

    return NextResponse.json({
      announcements: enrichedAnnouncements,
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
      },
    });

  } catch (error) {
    console.error('Error in organization announcements API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { slug } = await params;
    const body = await request.json();

    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, slug')
      .eq('slug', slug)
      .maybeSingle();

    if (orgError || !organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const { data: userMembership } = await supabase
      .from('org_memberships')
      .select('role, org_id')
      .eq('clerk_user_id', userId)
      .single();

    if (!userMembership) {
      return NextResponse.json({ error: 'User membership not found' }, { status: 404 });
    }

    if (userMembership.role !== 'super_admin' && userMembership.org_id !== organization.id) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    if (!['super_admin', 'org_admin', 'moderator', 'resident'].includes(userMembership.role)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const announcementData: Record<string, unknown> = {
      org_id: organization.id,
      title: body.title,
      body: body.body ?? body.content ?? null,
      author_clerk_id: userId,
      status: body.status || 'draft',
      priority: body.priority || 0,
      visibility: body.visibility || 'internal',
      tags: body.tags || [],
      scheduled_at: body.scheduled_at || null,
      expires_at: body.expires_at || null,
      location: body.location || null,
      metadata: body.metadata ?? {},
      image_url: body.image_url || null,
      image_layout: body.image_layout || null
    };

    if (body.primary_link !== undefined && body.primary_link !== null && String(body.primary_link).trim() !== '') {
      const pl = getValidatedAnnouncementRedirectTarget(String(body.primary_link));
      if (!pl) {
        return NextResponse.json({ error: 'Invalid primary_link URL' }, { status: 400 });
      }
      announcementData.primary_link = pl;
    } else if (body.primary_link === null || body.primary_link === '') {
      announcementData.primary_link = null;
    }

    if (
      body.qr_destination_url !== undefined &&
      body.qr_destination_url !== null &&
      String(body.qr_destination_url).trim() !== ''
    ) {
      const qr = getValidatedAnnouncementRedirectTarget(String(body.qr_destination_url));
      if (!qr) {
        return NextResponse.json({ error: 'Invalid qr_destination_url' }, { status: 400 });
      }
      announcementData.qr_destination_url = qr;
    } else if (body.qr_destination_url === null || body.qr_destination_url === '') {
      announcementData.qr_destination_url = null;
    }

    const { data: announcement, error: createError } = await supabase
      .from('announcements')
      .insert(announcementData)
      .select()
      .single();

    if (createError) {
      console.error('Error creating announcement:', createError);
      return NextResponse.json({ error: 'Failed to create announcement' }, { status: 500 });
    }

    return NextResponse.json({
      announcement,
      message: 'Announcement created successfully'
    });

  } catch (error) {
    console.error('Error in create announcement API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
