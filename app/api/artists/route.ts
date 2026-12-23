import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff';
import { isPublicArtist, PUBLIC_ARTIST_SELECT, toPublicArtist } from '@/lib/security/public-artist';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get('orgId');
    const role = searchParams.get('role');
    const studio = searchParams.get('studio');

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('artist_profiles')
      .select(PUBLIC_ARTIST_SELECT);

    if (orgId) {
      query = query.eq('organization_id', orgId);
    }

    if (role) {
      query = query.eq('role', role);
    }

    if (studio) {
      query = query.eq('studio', studio);
    }

    const { data: artists, error } = await query.order('name', { ascending: true });

    if (error) {
      console.error('Artists API: Error fetching artists:', error);
      return NextResponse.json({ error: 'Failed to fetch artists' }, { status: 500 });
    }

    const normalized = (artists || [])
      .filter((artist) => isPublicArtist(artist))
      .map((artist) => toPublicArtist(artist));

    return NextResponse.json({ artists: normalized }, { status: 200 });
  } catch (error) {
    console.error('Artists API: Unexpected error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { name, bio, profile_image_url, studio, role, org_id } = body;
    const access = await requireOrganizationStaff(org_id);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { data: artist, error } = await access.db
      .from('artist_profiles')
      .insert({
        name,
        bio,
        profile_image_url,
        studio,
        role,
        organization_id: access.orgId,
        status: 'active'
      })
      .select(PUBLIC_ARTIST_SELECT)
      .single();

    if (error) {
      console.error('Error creating artist profile:', error);
      return NextResponse.json({ error: 'Failed to create artist profile' }, { status: 500 });
    }

    return NextResponse.json({ artist: toPublicArtist(artist) }, { status: 201 });
  } catch (error) {
    console.error('Error in create artist API:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
