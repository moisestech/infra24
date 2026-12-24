import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff';
import { organizationIdFromRequest } from '@/lib/security/organization-id-from-request';
import { toPublicArtist } from '@/lib/security/public-artist';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

export async function GET(
  request: NextRequest,
  context: { params?: Promise<{ orgId: string }> | { orgId: string } } = {}
) {
  try {
    const orgId = await organizationIdFromRequest(request, context);

    if (!orgId) {
      return NextResponse.json(
        { error: 'Organization ID is required' },
        { status: 400 }
      );
    }

    // Get artists for the organization
    const { data: artists, error } = await supabase
      .from('artist_profiles')
      .select(`
        id,
        name,
        bio,
        profile_image,
        skills,
        mediums,
        website_url,
        instagram_handle,
        is_public
      `)
      .eq('organization_id', orgId)
      .eq('is_active', true)
      .order('name');

    if (error) {
      console.error('Error fetching artists:', error);
      return NextResponse.json(
        { error: 'Failed to fetch artists' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      artists: (artists || [])
        .filter((artist) => artist.is_public !== false)
        .map((artist) => toPublicArtist(artist)),
    });
  } catch (error) {
    console.error('Error in artists API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params?: Promise<{ orgId: string }> | { orgId: string } } = {}
) {
  try {
    const orgId = await organizationIdFromRequest(request, context);
    const access = await requireOrganizationStaff(orgId);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const body = await request.json();
    const { name, bio, profile_image, skills, mediums, website_url, instagram_handle } = body;

    // Create new artist profile
    const { data: artist, error } = await access.db
      .from('artist_profiles')
      .insert({
        organization_id: access.orgId,
        name,
        bio,
        profile_image,
        skills,
        mediums,
        website_url,
        instagram_handle,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating artist:', error);
      return NextResponse.json(
        { error: 'Failed to create artist' },
        { status: 500 }
      );
    }

    return NextResponse.json(artist, { status: 201 });
  } catch (error) {
    console.error('Error in artists POST API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}