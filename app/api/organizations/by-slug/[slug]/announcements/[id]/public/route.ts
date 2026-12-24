import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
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
  { params }: { params: Promise<{ slug: string; id: string }> }
) {
  try {
    const { slug, id } = await params;
    if (!slug || !id) {
      return NextResponse.json({ error: 'Organization slug and announcement ID are required' }, { status: 400 });
    }

    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, slug')
      .eq('slug', slug)
      .maybeSingle();

    if (orgError) {
      console.error('Error loading organization for public announcement:', orgError);
      return NextResponse.json({ error: 'Failed to fetch announcement' }, { status: 500 });
    }

    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const { data: announcement, error } = await supabase
      .from('announcements')
      .select(PUBLIC_ANNOUNCEMENT_SELECT)
      .eq('id', id)
      .eq('org_id', organization.id)
      .is('deleted_at', null)
      .in('visibility', ['public', 'both'])
      .maybeSingle();

    if (error) {
      console.error('Error fetching public announcement:', error);
      return NextResponse.json({ error: 'Failed to fetch announcement' }, { status: 500 });
    }

    if (!announcement) {
      return NextResponse.json({ error: 'Announcement not found or not publicly accessible' }, { status: 404 });
    }

    return NextResponse.json({
      announcement: toPublicAnnouncement(announcement),
      organization
    });

  } catch (error) {
    console.error('Error in public announcement API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
