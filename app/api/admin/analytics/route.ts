import { NextRequest } from 'next/server';
import { requireStaffFromRequest, staffError, staffJson } from '@/lib/security/require-staff-from-request';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const staff = await requireStaffFromRequest(req);
    if (!staff.ok) return staff.response;

    const { searchParams } = new URL(req.url);
    const range = searchParams.get('range') || '30d';
    const orgId = staff.access.orgId;
    const supabaseAdmin = staff.access.db;

    const now = new Date();
    const daysBack = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 365;
    const startDate = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);

    const { count: totalBookings } = await supabaseAdmin.from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('org_id', orgId);

    const { data: revenueData } = await supabaseAdmin.from('bookings')
      .select('amount_total, payment_status')
      .eq('org_id', orgId)
      .not('amount_total', 'is', null);

    const totalRevenue = revenueData?.filter(b => b.payment_status === 'succeeded')
      .reduce((sum, booking) => sum + (booking.amount_total || 0), 0) || 0;

    const { data: orgBookingIds } = await supabaseAdmin.from('bookings')
      .select('id')
      .eq('org_id', orgId);
    const bookingIds = (orgBookingIds || []).map((booking) => booking.id);

    let totalUsers = 0;
    let userBookings: Array<{ user_id: string | null }> = [];
    let userGrowth: Array<{ created_at: string; user_id: string | null }> = [];
    let roleData: Array<{ role: string | null; user_id: string | null }> = [];

    if (bookingIds.length > 0) {
      const usersCount = await supabaseAdmin
        .from('booking_participants')
        .select('user_id', { count: 'exact', head: true })
        .in('booking_id', bookingIds)
        .not('user_id', 'is', null);
      totalUsers = usersCount.count || 0;

      const bookingsByUser = await supabaseAdmin
        .from('booking_participants')
        .select('user_id')
        .in('booking_id', bookingIds)
        .not('user_id', 'is', null);
      userBookings = bookingsByUser.data || [];

      const growth = await supabaseAdmin
        .from('booking_participants')
        .select('created_at, user_id')
        .in('booking_id', bookingIds)
        .gte('created_at', startDate.toISOString())
        .order('created_at', { ascending: true });
      userGrowth = growth.data || [];

      const roles = await supabaseAdmin
        .from('booking_participants')
        .select('role, user_id')
        .in('booking_id', bookingIds)
        .not('user_id', 'is', null);
      roleData = roles.data || [];
    }

    const averageBookingValue = totalBookings ? totalRevenue / totalBookings : 0;

    const { count: confirmedBookings } = await supabaseAdmin.from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('org_id', orgId)
      .eq('status', 'confirmed');

    const { count: successfulPayments } = await supabaseAdmin.from('bookings')
      .select('*', { count: 'exact', head: true })
      .eq('org_id', orgId)
      .eq('payment_status', 'succeeded');

    const bookingSuccessRate = totalBookings ? (confirmedBookings || 0) / totalBookings : 0;
    const paymentSuccessRate = totalBookings ? (successfulPayments || 0) / totalBookings : 0;

    const userBookingCounts = new Map();
    userBookings?.forEach(participant => {
      const count = userBookingCounts.get(participant.user_id) || 0;
      userBookingCounts.set(participant.user_id, count + 1);
    });

    const retainedUsers = Array.from(userBookingCounts.values()).filter(count => count > 1).length;
    const userRetentionRate = totalUsers ? retainedUsers / totalUsers : 0;

    const { data: bookingsOverTime } = await supabaseAdmin.from('bookings')
      .select('created_at, amount_total, payment_status')
      .eq('org_id', orgId)
      .gte('created_at', startDate.toISOString())
      .order('created_at', { ascending: true });

    const dailyStats = new Map();
    bookingsOverTime?.forEach(booking => {
      const date = new Date(booking.created_at).toISOString().split('T')[0];
      if (!dailyStats.has(date)) {
        dailyStats.set(date, { bookings: 0, revenue: 0 });
      }
      const stats = dailyStats.get(date);
      stats.bookings += 1;
      if (booking.payment_status === 'succeeded') {
        stats.revenue += booking.amount_total || 0;
      }
    });

    const bookingsOverTimeArray = Array.from(dailyStats.entries()).map(([date, stats]) => ({
      date,
      bookings: stats.bookings,
      revenue: stats.revenue
    }));

    const dailyUsers = new Map();
    const uniqueUsers = new Set();
    userGrowth?.forEach(participant => {
      const date = new Date(participant.created_at).toISOString().split('T')[0];
      if (!dailyUsers.has(date)) {
        dailyUsers.set(date, { new_users: 0, total_users: 0 });
      }
      const stats = dailyUsers.get(date);
      if (!uniqueUsers.has(participant.user_id)) {
        stats.new_users += 1;
        uniqueUsers.add(participant.user_id);
      }
      stats.total_users = uniqueUsers.size;
    });

    const userGrowthArray = Array.from(dailyUsers.entries()).map(([date, stats]) => ({
      date,
      new_users: stats.new_users,
      total_users: stats.total_users
    }));

    const { data: resourceBookings } = await supabaseAdmin.from('bookings')
      .select('resource_id, resource_type, amount_total, payment_status')
      .eq('org_id', orgId)
      .gte('created_at', startDate.toISOString());

    const resourceStats = new Map();
    resourceBookings?.forEach(booking => {
      const key = `${booking.resource_type}-${booking.resource_id}`;
      if (!resourceStats.has(key)) {
        resourceStats.set(key, {
          resource_name: `${booking.resource_type} ${booking.resource_id}`,
          booking_count: 0,
          revenue: 0
        });
      }
      const stats = resourceStats.get(key);
      stats.booking_count += 1;
      if (booking.payment_status === 'succeeded') {
        stats.revenue += booking.amount_total || 0;
      }
    });

    const mostPopularResources = Array.from(resourceStats.values())
      .sort((a, b) => b.booking_count - a.booking_count)
      .slice(0, 10);

    const { data: orgBookings } = await supabaseAdmin.from('bookings')
      .select('org_id, amount_total, payment_status')
      .eq('org_id', orgId)
      .gte('created_at', startDate.toISOString());

    const orgStats = new Map();
    orgBookings?.forEach(booking => {
      if (!orgStats.has(booking.org_id)) {
        orgStats.set(booking.org_id, {
          organization_name: `Org ${booking.org_id}`,
          booking_count: 0,
          revenue: 0
        });
      }
      const stats = orgStats.get(booking.org_id);
      stats.booking_count += 1;
      if (booking.payment_status === 'succeeded') {
        stats.revenue += booking.amount_total || 0;
      }
    });

    const topOrganizations = Array.from(orgStats.values())
      .sort((a, b) => b.booking_count - a.booking_count)
      .slice(0, 10);

    const roleCounts = new Map();
    roleData?.forEach(participant => {
      const count = roleCounts.get(participant.role) || 0;
      roleCounts.set(participant.role, count + 1);
    });

    const totalRoleUsers = Array.from(roleCounts.values()).reduce((sum, count) => sum + count, 0);
    const userRolesDistribution = Array.from(roleCounts.entries()).map(([role, count]) => ({
      role,
      count,
      percentage: totalRoleUsers ? (count / totalRoleUsers) * 100 : 0
    }));

    const { data: timeData } = await supabaseAdmin.from('bookings')
      .select('start_time, end_time, created_at')
      .eq('org_id', orgId)
      .gte('created_at', startDate.toISOString());

    const averageBookingDuration = timeData && timeData.length > 0 ? timeData.reduce((sum, booking) => {
      const start = new Date(booking.start_time);
      const end = new Date(booking.end_time);
      return sum + (end.getTime() - start.getTime()) / (1000 * 60);
    }, 0) / timeData.length : 0;

    const hourCounts = new Map();
    timeData?.forEach(booking => {
      const hour = new Date(booking.start_time).getHours();
      const count = hourCounts.get(hour) || 0;
      hourCounts.set(hour, count + 1);
    });

    const peakBookingHours = Array.from(hourCounts.entries())
      .map(([hour, booking_count]) => ({ hour, booking_count }))
      .sort((a, b) => b.booking_count - a.booking_count)
      .slice(0, 12);

    const analytics = {
      overview: {
        total_bookings: totalBookings || 0,
        total_revenue: totalRevenue,
        total_users: totalUsers || 0,
        average_booking_value: averageBookingValue,
        booking_success_rate: bookingSuccessRate,
        user_retention_rate: userRetentionRate
      },
      trends: {
        bookings_over_time: bookingsOverTimeArray,
        user_growth: userGrowthArray
      },
      top_metrics: {
        most_popular_resources: mostPopularResources,
        top_organizations: topOrganizations,
        user_roles_distribution: userRolesDistribution
      },
      performance: {
        conversion_rates: {
          booking_to_payment: paymentSuccessRate,
          payment_success: paymentSuccessRate,
          user_activation: userRetentionRate
        },
        time_metrics: {
          average_booking_duration: averageBookingDuration,
          peak_booking_hours: peakBookingHours
        }
      }
    };

    return staffJson({ analytics });
  } catch (error) {
    console.error('Error fetching analytics:', error);
    return staffError('Failed to fetch analytics', 500);
  }
}
