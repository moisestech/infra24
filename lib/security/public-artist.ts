const PUBLIC_ARTIST_FIELDS = [
  'id',
  'name',
  'bio',
  'avatar_url',
  'profile_image',
  'cover_image_url',
  'website',
  'website_url',
  'instagram',
  'instagram_handle',
  'studio_type',
  'studio_location',
  'skills',
  'mediums',
  'location',
  'is_public',
  'is_featured',
  'created_at',
  'updated_at',
  'organization_id',
] as const

// Live artist_profiles has profile_image, not avatar_url / cover_image_url / website / instagram / location.
export const PUBLIC_ARTIST_SELECT =
  'id, name, bio, profile_image, website_url, instagram_handle, studio_type, studio_location, skills, mediums, is_public, is_featured, created_at, updated_at, organization_id'

export function toPublicArtist(artist: unknown) {
  const row = (artist && typeof artist === 'object' ? artist : {}) as Record<string, unknown>
  const safe: Record<string, unknown> = {}
  for (const field of PUBLIC_ARTIST_FIELDS) {
    if (field in row) safe[field] = row[field]
  }
  safe.profile_image = row.profile_image || row.avatar_url || null
  if (row.organizations) safe.organizations = row.organizations
  return safe
}

export function isPublicArtist(artist: unknown) {
  const row = (artist && typeof artist === 'object' ? artist : {}) as Record<string, unknown>
  return row.is_public !== false
}
