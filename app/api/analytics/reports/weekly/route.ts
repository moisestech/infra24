export const dynamic = 'force-dynamic';

/**
 * Weekly Booking Reports API
 * Generates automated weekly booking summaries and reports
 */

import { NextRequest } from 'next/server'
import { requireStaffFromRequest, staffError, staffJson } from '@/lib/security/require-staff-from-request'
import { isSafeDateParam } from '@/lib/security/booking-response'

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
    const weekStart = searchParams.get('week_start')

    const staff = await requireStaffFromRequest(request)
    if (!staff.ok) return staff.response

    if (weekStart && !isSafeDateParam(weekStart)) {
      return staffError('Invalid week_start', 400)
    }

    const startDate = weekStart ? new Date(weekStart) : getWeekStart(new Date())
    const endDate = new Date(startDate)
    endDate.setDate(endDate.getDate() + 6)
    endDate.setHours(23, 59, 59, 999)

    const startDateStr = startDate.toISOString().split('T')[0]
    const endDateStr = endDate.toISOString().split('T')[0]

    const { data: organization } = await staff.access.db
      .from('organizations')
      .select('name, slug')
      .eq('id', staff.access.orgId)
      .maybeSingle()

    const { data: bookings, error } = await staff.access.db
      .from('bookings')
      .select('id, resource_id, status, start_time, end_time, price, metadata')
      .eq('org_id', staff.access.orgId)
      .gte('start_time', startDateStr)
      .lte('start_time', `${endDateStr}T23:59:59.999Z`)

    if (error) {
      console.error('Error generating weekly report:', error)
      return staffError('Failed to generate weekly report', 500)
    }

    const rows = (bookings || []) as BookingRow[]
    const resourceIds = Array.from(new Set(rows.map((row) => row.resource_id).filter(Boolean))) as string[]
    const { data: resources } = resourceIds.length
      ? await staff.access.db
          .from('resources')
          .select('id, title, metadata')
          .eq('org_id', staff.access.orgId)
          .in('id', resourceIds)
      : { data: [] as Array<{ id: string; title: string; metadata: Record<string, unknown> | null }> }

    const resourceById = new Map((resources || []).map((resource) => [resource.id, resource]))
    const durations = rows.map((row) => durationMinutes(row.start_time, row.end_time)).filter((value) => Number.isFinite(value))

    const hostEmails = new Set<string>()
    const artistEmails = new Set<string>()
    rows.forEach((row) => {
      if (row.metadata && typeof row.metadata.host === 'string') hostEmails.add(row.metadata.host)
      if (row.metadata && typeof row.metadata.artist === 'string') artistEmails.add(row.metadata.artist)
    })

    const summary = {
      total_bookings: rows.length,
      confirmed_bookings: rows.filter((row) => row.status === 'confirmed').length,
      cancelled_bookings: rows.filter((row) => row.status === 'cancelled').length,
      completed_bookings: rows.filter((row) => row.status === 'completed').length,
      avg_duration_minutes: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : 0,
      total_revenue: rows.reduce((sum, row) => sum + (row.price || 0), 0),
      unique_artists: artistEmails.size,
      active_hosts: hostEmails.size,
    }

    const dailyMap = new Map<string, BookingRow[]>()
    rows.forEach((row) => {
      const date = new Date(row.start_time).toISOString().split('T')[0]
      const list = dailyMap.get(date) || []
      list.push(row)
      dailyMap.set(date, list)
    })

    const daily_breakdown = Array.from(dailyMap.entries())
      .map(([booking_date, dayBookings]) => {
        const dayDurations = dayBookings
          .map((row) => durationMinutes(row.start_time, row.end_time))
          .filter((value) => Number.isFinite(value))
        return {
          booking_date,
          total_bookings: dayBookings.length,
          confirmed_bookings: dayBookings.filter((row) => row.status === 'confirmed').length,
          cancelled_bookings: dayBookings.filter((row) => row.status === 'cancelled').length,
          completed_bookings: dayBookings.filter((row) => row.status === 'completed').length,
          avg_duration_minutes: dayDurations.length
            ? dayDurations.reduce((sum, value) => sum + value, 0) / dayDurations.length
            : 0,
          daily_revenue: dayBookings.reduce((sum, row) => sum + (row.price || 0), 0),
        }
      })
      .sort((a, b) => a.booking_date.localeCompare(b.booking_date))

    const resourceMap = new Map<string, BookingRow[]>()
    rows.forEach((row) => {
      const key = row.resource_id || 'unknown'
      const list = resourceMap.get(key) || []
      list.push(row)
      resourceMap.set(key, list)
    })

    const resource_breakdown = Array.from(resourceMap.entries())
      .map(([resourceId, resourceBookings]) => {
        const resource = resourceById.get(resourceId)
        const metadata = resource?.metadata && typeof resource.metadata === 'object' ? resource.metadata : {}
        const resourceDurations = resourceBookings
          .map((row) => durationMinutes(row.start_time, row.end_time))
          .filter((value) => Number.isFinite(value))
        return {
          resource_title: resource?.title || null,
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
      .sort((a, b) => b.booking_count - a.booking_count)

    const hostMap = new Map<string, BookingRow[]>()
    rows.forEach((row) => {
      const host = row.metadata && typeof row.metadata.host === 'string' ? row.metadata.host : null
      if (!host) return
      const list = hostMap.get(host) || []
      list.push(row)
      hostMap.set(host, list)
    })

    const host_breakdown = Array.from(hostMap.entries())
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

    return staffJson({
      organization: organization,
      period: {
        week_start: startDateStr,
        week_end: endDateStr,
        week_number: getWeekNumber(startDate)
      },
      summary,
      daily_breakdown,
      resource_breakdown,
      host_breakdown,
      generated_at: new Date().toISOString(),
      report_type: 'weekly_booking_summary'
    })
  } catch (error: unknown) {
    console.error('Error in weekly reports API:', error)
    return staffError('Internal server error', 500)
  }
}

function getWeekStart(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  return new Date(d.setDate(diff))
}

function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
}
