const PUBLIC_ANNOUNCEMENT_FIELDS = [
  'id',
  'title',
  'body',
  'content',
  'type',
  'sub_type',
  'priority',
  'visibility',
  'starts_at',
  'ends_at',
  'scheduled_at',
  'expires_at',
  'published_at',
  'location',
  'people',
  'external_orgs',
  'metadata',
  'status',
  'tags',
  'primary_link',
  'qr_destination_url',
  'additional_info',
  'created_at',
  'updated_at',
  'image_url',
  'image_layout',
  'media',
  'org_id',
] as const

// Live announcements uses body/org_id. content, is_active, created_by, updated_by, and organization_id are absent.
export const PUBLIC_ANNOUNCEMENT_SELECT =
  'id, title, body, type, sub_type, priority, visibility, starts_at, ends_at, scheduled_at, expires_at, published_at, location, people, external_orgs, metadata, status, tags, primary_link, qr_destination_url, additional_info, created_at, updated_at, image_url, image_layout, media, org_id, author_clerk_id'

export function toPublicAnnouncement(announcement: unknown) {
  const row = (announcement && typeof announcement === 'object' ? announcement : {}) as Record<string, unknown>
  const safe: Record<string, unknown> = {}
  for (const field of PUBLIC_ANNOUNCEMENT_FIELDS) {
    if (field in row) safe[field] = row[field]
  }
  safe.content = row.body || row.content || null
  safe.body = row.body || row.content || null
  return safe
}

export function isPublicAnnouncementVisibility(visibility: unknown) {
  return visibility === 'public' || visibility === 'both'
}
