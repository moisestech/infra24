import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { isPublicArtist, PUBLIC_ARTIST_SELECT, toPublicArtist } from '@/lib/security/public-artist';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const artistId = params.id;
    const supabase = getSupabaseAdmin();

    const { data: artist, error } = await supabase
      .from('artist_profiles')
      .select(`
        ${PUBLIC_ARTIST_SELECT},
        organizations (
          id,
          name,
          slug
        )
      `)
      .eq('id', artistId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching artist:', error);
      return NextResponse.json(
        { error: 'Failed to fetch artist' },
        { status: 500 }
      );
    }

    if (!artist || !isPublicArtist(artist)) {
      return NextResponse.json(
        { error: 'Artist not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      artist: toPublicArtist(artist),
      success: true
    });
  } catch (error) {
    console.error('Unexpected error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
