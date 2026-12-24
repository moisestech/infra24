const PUBLIC_WORKSHOP_FIELDS = [
  'id',
  'title',
  'description',
  'content',
  'category',
  'level',
  'duration_minutes',
  'max_participants',
  'price',
  'instructor',
  'outcomes',
  'prerequisites',
  'materials',
  'image_url',
  'featured',
  'status',
  'metadata',
  'organization_id',
  'learn_difficulty',
  'has_learn_content',
  'learning_objectives',
  'estimated_learn_time',
  'course_available',
  'workshop_outline',
  'what_youll_learn',
  'materials_needed',
  'start_date',
  'created_at',
  'updated_at',
  'type',
  'is_public',
] as const

export const PUBLIC_WORKSHOP_SELECT = PUBLIC_WORKSHOP_FIELDS.join(', ')

export function toPublicWorkshop(workshop: unknown) {
  const row = (workshop && typeof workshop === 'object' ? workshop : {}) as Record<string, unknown>
  const safe: Record<string, unknown> = {}
  for (const field of PUBLIC_WORKSHOP_FIELDS) {
    if (field in row) safe[field] = row[field]
  }
  return safe
}

export function isPublicWorkshop(workshop: unknown) {
  const row = (workshop && typeof workshop === 'object' ? workshop : {}) as Record<string, unknown>
  if (row.is_public === false) return false
  if (row.is_active === false) return false
  const status = typeof row.status === 'string' ? row.status.toLowerCase() : ''
  return status !== 'draft' && status !== 'archived'
}
