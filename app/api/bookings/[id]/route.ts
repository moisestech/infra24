import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

const PRIVATE = { 'Cache-Control': 'private, no-store' }
const BOOKING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function publicBooking(booking: Record<string, unknown>) {
  const metadata = booking.metadata && typeof booking.metadata === 'object'
    ? { ...(booking.metadata as Record<string, unknown>) }
    : {}
  delete metadata.reschedule_token
  return { ...booking, metadata }
}

export async function GET(
  _request: NextRequest,
  context: { params?: Promise<{ id: string }> | { id: string } }
) {
  try {
    const params = context?.params ? await context.params : undefined
    const bookingId = params?.id
    if (!bookingId || !BOOKING_ID.test(bookingId)) {
      return NextResponse.json({ error: 'A valid booking ID is required' }, { status: 400, headers: PRIVATE })
    }

    const supabaseAdmin = getSupabaseAdmin()
    const { data: booking, error } = await supabaseAdmin
      .from('bookings')
      .select(`
        *,
        booking_participants (
          user_id,
          status
        )
      `)
      .eq('id', bookingId)
      .maybeSingle()

    if (error) {
      console.error('Error fetching booking:', error)
      return NextResponse.json({ error: 'Failed to fetch booking' }, { status: 500, headers: PRIVATE })
    }
    if (!booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404, headers: PRIVATE })
    }

    let resources = null
    if (booking.resource_id) {
      const { data: resource } = await supabaseAdmin
        .from('resources')
        .select('id, title, location')
        .eq('id', booking.resource_id)
        .maybeSingle()
      resources = resource
    }

    return NextResponse.json({ booking: publicBooking({ ...booking, resources }) }, { headers: PRIVATE })
  } catch (error) {
    console.error('Error in booking GET API:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500, headers: PRIVATE })
  }
}
