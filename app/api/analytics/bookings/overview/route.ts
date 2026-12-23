export const dynamic = 'force-dynamic';

/**
 * Booking Analytics Overview API
 * Provides comprehensive booking metrics and statistics
 */

import { NextRequest } from 'next/server'
import { requireStaffFromRequest, staffError, staffJson } from '@/lib/security/require-staff-from-request'
import { isSafeDateParam, isUuid } from '@/lib/security/booking-response'

type BookingRow = {
  id: string
  resource_id: string | null
  status: string | null
  start_time: string
  end_time: string
  price: number | null
  metadata: Record<string, unknown> | null
}

function durationMinutes(start: string, end: string) {
  return (new Date(end).getTime() - new Date(start).getTime()) / (1000 * 60)
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const startDate = searchParams.get('start_date')
    const endDate = searchParams.get('end_date')
    const resourceId = searchParams.get('resource_id')

    const staff = await requireStaffFromRequest(request)
    if (!staff.ok) return staff.response

    if (startDate && !isSafeDateParam(startDate)) {
      return staffError('Invalid start_date', 400)
    }
    if (endDate && !isSafeDateParam(endDate)) {
      return staffError('Invalid end_date', 400)
    }
    if (resourceId && !isUuid(resourceId)) {
      return staffError('Invalid resource_id', 400)
    }

    let bookingsQuery = staff.access.db
      .from('bookings')
      .select('id, resource_id, status, start_time, end_time, price, metadata')
      .eq('org_id', staff.access.orgId)

    if (startDate) bookingsQuery = bookingsQuery.gte('start_time', startDate)
    if (endDate) bookingsQuery = bookingsQuery.lte('start_time', endDate)
    if (resourceId) bookingsQuery = bookingsQuery.eq('resource_id', resourceId)

    const { data: bookings, error: bookingsError } = await bookingsQuery
    if (bookingsError) {
      console.error('Error fetching booking analytics:', bookingsError)
      return staffError('Failed to fetch booking analytics', 500)
    }

    const rows = (bookings || []) as BookingRow[]
    const now = Date.now()
    const durations = rows.map((row) => durationMinutes(row.start_time, row.end_time)).filter((value) => Number.isFinite(value))

    const overview = {
      total_bookings: rows.length,
      confirmed_bookings: rows.filter((row) => row.status === 'confirmed').length,
      cancelled_bookings: rows.filter((row) => row.status === 'cancelled').length,
      completed_bookings: rows.filter((row) => row.status === 'completed').length,
      upcoming_bookings: rows.filter((row) => new Date(row.start_time).getTime() > now).length,
      past_bookings: rows.filter((row) => new Date(row.start_time).getTime() < now && row.status === 'confirmed').length,
      avg_duration_minutes: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : 0,
      total_revenue: rows.reduce((sum, row) => sum + (row.price || 0), 0),
    }

    const { data: resources, error: resourcesError } = await staff.access.db
      .from('resources')
      .select('id, title, metadata')
      .eq('org_id', staff.access.orgId)
      .eq('is_active', true)

    if (resourcesError) {
      console.error('Error fetching booking analytics resources:', resourcesError)
      return staffError('Failed to fetch booking analytics', 500)
    }

    const resourceStats = (resources || []).map((resource) => {
      const resourceBookings = rows.filter((row) => row.resource_id === resource.id)
      const resourceDurations = resourceBookings
        .map((row) => durationMinutes(row.start_time, row.end_time))
        .filter((value) => Number.isFinite(value))
      const metadata = resource.metadata && typeof resource.metadata === 'object'
        ? resource.metadata as Record<string, unknown>
        : {}
      return {
        id: resource.id,
        title: resource.title,
        booking_type: metadata.booking_type ?? null,
        booking_count: resourceBookings.length,
        confirmed_count: resourceBookings.filter((row) => row.status === 'confirmed').length,
        cancelled_count: resourceBookings.filter((row) => row.status === 'cancelled').length,
        avg_duration: resourceDurations.length
          ? resourceDurations.reduce((sum, value) => sum + value, 0) / resourceDurations.length
          : 0,
        total_revenue: resourceBookings.reduce((sum, row) => sum + (row.price || 0), 0),
      }
    })

    const hostMap = new Map<string, BookingRow[]>()
    rows.forEach((row) => {
      const host = row.metadata && typeof row.metadata.host === 'string' ? row.metadata.host : null
      if (!host) return
      const list = hostMap.get(host) || []
      list.push(row)
      hostMap.set(host, list)
    })

    const hosts = Array.from(hostMap.entries())
      .map(([host_email, hostBookings]) => {
        const hostDurations = hostBookings
          .map((row) => durationMinutes(row.start_time, row.end_time))
          .filter((value) => Number.isFinite(value))
        return {
          host_email,
          booking_count: hostBookings.length,
          confirmed_count: hostBookings.filter((row) => row.status === 'confirmed').length,
          cancelled_count: hostBookings.filter((row) => row.status === 'cancelled').length,
          avg_duration: hostDurations.length
            ? hostDurations.reduce((sum, value) => sum + value, 0) / hostDurations.length
            : 0,
        }
      })
      .sort((a, b) => b.booking_count - a.booking_count)

    const dailyMap = new Map<string, BookingRow[]>()
    rows.forEach((row) => {
      const date = new Date(row.start_time).toISOString().split('T')[0]
      const list = dailyMap.get(date) || []
      list.push(row)
      dailyMap.set(date, list)
    })

    const daily_trends = Array.from(dailyMap.entries())
      .map(([booking_date, dayBookings]) => ({
        booking_date,
        daily_bookings: dayBookings.length,
        daily_confirmed: dayBookings.filter((row) => row.status === 'confirmed').length,
        daily_cancelled: dayBookings.filter((row) => row.status === 'cancelled').length,
      }))
      .sort((a, b) => b.booking_date.localeCompare(a.booking_date))
      .slice(0, 30)

    return staffJson({
      overview,
      resources: resourceStats,
      hosts,
      daily_trends,
      generated_at: new Date().toISOString(),
      filters: {
        org_id: staff.access.orgId,
        start_date: startDate,
        end_date: endDate,
        resource_id: resourceId,
      },
    })
  } catch (error: unknown) {
    console.error('Error in booking analytics API:', error)
    return staffError('Internal server error', 500)
  }
}
