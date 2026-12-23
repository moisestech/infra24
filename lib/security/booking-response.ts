const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE = /^\d{4}-\d{2}-\d{2}(?:[T ][0-9:.+-Z]*)?$/

export const PRIVATE_NO_STORE = { 'Cache-Control': 'private, no-store' }

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value)
}

export function isSafeDateParam(value: string | null | undefined): value is string {
  return typeof value === 'string' && DATE.test(value)
}

export function stripBookingSecrets<T extends Record<string, unknown>>(booking: T): T {
  const metadata = booking.metadata && typeof booking.metadata === 'object' && !Array.isArray(booking.metadata)
    ? { ...(booking.metadata as Record<string, unknown>) }
    : booking.metadata
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    delete (metadata as Record<string, unknown>).reschedule_token
  }
  return { ...booking, metadata }
}

export function publicBookingCreatePayload(booking: Record<string, unknown>) {
  const safe = stripBookingSecrets(booking)
  return {
    id: safe.id,
    org_id: safe.org_id,
    resource_id: safe.resource_id,
    title: safe.title,
    description: safe.description,
    start_time: safe.start_time,
    end_time: safe.end_time,
    status: safe.status,
    capacity: safe.capacity,
    location: safe.location,
    notes: safe.notes,
    price: safe.price,
    currency: safe.currency,
    user_name: safe.user_name,
    user_email: safe.user_email,
    resources: safe.resources,
    organizations: safe.organizations
      ? {
          id: (safe.organizations as Record<string, unknown>).id,
          name: (safe.organizations as Record<string, unknown>).name,
          slug: (safe.organizations as Record<string, unknown>).slug,
        }
      : undefined,
    metadata: safe.metadata,
  }
}

export function orgIdFromSearchParams(searchParams: URLSearchParams): string | undefined {
  return (
    searchParams.get('org_id') ||
    searchParams.get('orgId') ||
    searchParams.get('organization_id') ||
    searchParams.get('organizationId') ||
    undefined
  )
}
