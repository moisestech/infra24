import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { enrichAnnouncementsPeople } from '@/lib/enrich-people-data';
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
      console.error('Error loading organization for public announcements:', orgError);
      return NextResponse.json({ error: 'Failed to fetch announcements' }, { status: 500 });
    }

    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const { data: announcements, error } = await supabase
      .from('announcements')
      .select(PUBLIC_ANNOUNCEMENT_SELECT)
      .eq('org_id', organization.id)
      .is('deleted_at', null)
      .in('visibility', ['public', 'both'])
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching public announcements:', error);
      return NextResponse.json(
        { error: 'Failed to fetch announcements' },
        { status: 500 }
      );
    }

    const publicAnnouncements = (announcements || []).map((announcement) => toPublicAnnouncement(announcement));
    const enrichedAnnouncements = await enrichAnnouncementsPeople(publicAnnouncements, organization);

    return NextResponse.json({
      announcements: enrichedAnnouncements,
      organization,
    });

  } catch (error) {
    console.error('Error in public announcements API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
