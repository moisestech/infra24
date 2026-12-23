import { NextRequest } from 'next/server';
import { requireStaffFromRequest, staffError, staffJson } from '@/lib/security/require-staff-from-request';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const staff = await requireStaffFromRequest(req);
    if (!staff.ok) return staff.response;

    const { searchParams } = new URL(req.url);
    const timeRange = searchParams.get('range') || '30d';

    const now = new Date();
    const daysBack = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : timeRange === '90d' ? 90 : 365;
    const startDate = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);
    const supabaseAdmin = staff.access.db;
    const orgId = staff.access.orgId;

    const scoped = () => supabaseAdmin.from('bookings').select('*', { count: 'exact', head: true }).eq('org_id', orgId);

    const { count: totalBookings } = await scoped();
    const { count: pendingBookings } = await scoped().eq('status', 'pending');
    const { count: confirmedBookings } = await scoped().eq('status', 'confirmed');
    const { count: cancelledBookings } = await scoped().eq('status', 'cancelled');

    const { data: revenueData } = await supabaseAdmin.from('bookings')
      .select('amount_total, payment_status')
      .eq('org_id', orgId)
      .not('amount_total', 'is', null);

    const totalRevenue = revenueData?.reduce((sum, booking) => {
      if (booking.payment_status === 'succeeded') {
        return sum + (booking.amount_total || 0);
      }
      return sum;
    }, 0) || 0;

    const { count: groupBookings } = await scoped().eq('is_group_booking', true);
    const { count: individualBookings } = await scoped().eq('is_group_booking', false);
    const { count: recentBookings } = await scoped()
      .gte('created_at', new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString());
    const { count: rangeBookings } = await scoped()
      .gte('created_at', startDate.toISOString());

    const stats = {
      total_bookings: totalBookings || 0,
      pending_bookings: pendingBookings || 0,
      confirmed_bookings: confirmedBookings || 0,
      cancelled_bookings: cancelledBookings || 0,
      total_revenue: totalRevenue,
      group_bookings: groupBookings || 0,
      individual_bookings: individualBookings || 0,
      recent_bookings: recentBookings || 0,
      range_bookings: rangeBookings || 0,
      average_booking_value: totalBookings ? totalRevenue / totalBookings : 0,
      booking_success_rate: totalBookings ? (confirmedBookings || 0) / totalBookings : 0
    };

    return staffJson({ stats });
  } catch (error) {
    console.error('Error fetching booking stats:', error);
    return staffError('Failed to fetch booking stats', 500);
  }
}
