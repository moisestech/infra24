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

    const { data: allParticipants } = await supabaseAdmin
      .from('booking_participants')
      .select('user_id, role, created_at, bookings!inner(org_id)')
      .eq('bookings.org_id', staff.access.orgId)
      .not('user_id', 'is', null);

    const roleCounts = {
      public: 0,
      member: 0,
      resident_artist: 0,
      staff: 0,
      admin: 0
    };

    const uniqueUsers = new Set();
    const activeUsers = new Set();
    const newUsersThisMonth = new Set();

    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastLoginThreshold = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    allParticipants?.forEach(participant => {
      uniqueUsers.add(participant.user_id);

      if (participant.role in roleCounts) {
        roleCounts[participant.role as keyof typeof roleCounts]++;
      }

      if (new Date(participant.created_at) > lastLoginThreshold) {
        activeUsers.add(participant.user_id);
      }

      if (new Date(participant.created_at) > currentMonthStart) {
        newUsersThisMonth.add(participant.user_id);
      }
    });

    const { data: rangeParticipants } = await supabaseAdmin
      .from('booking_participants')
      .select('user_id, created_at, bookings!inner(org_id)')
      .eq('bookings.org_id', staff.access.orgId)
      .gte('created_at', startDate.toISOString());

    const rangeUsers = new Set(rangeParticipants?.map(p => p.user_id) || []);

    const stats = {
      total_users: uniqueUsers.size,
      active_users: activeUsers.size,
      members: roleCounts.member,
      resident_artists: roleCounts.resident_artist,
      staff: roleCounts.staff,
      admins: roleCounts.admin,
      public_users: roleCounts.public,
      new_users_this_month: newUsersThisMonth.size,
      range_users: rangeUsers.size,
      user_retention_rate: uniqueUsers.size > 0 ? activeUsers.size / uniqueUsers.size : 0,
      growth_rate: uniqueUsers.size > 0 ? newUsersThisMonth.size / uniqueUsers.size : 0
    };

    return staffJson({ stats });
  } catch (error) {
    console.error('Error fetching user stats:', error);
    return staffError('Failed to fetch user stats', 500);
  }
}
