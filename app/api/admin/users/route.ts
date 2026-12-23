import { NextRequest } from 'next/server';
import { requireStaffFromRequest, staffError, staffJson } from '@/lib/security/require-staff-from-request';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const staff = await requireStaffFromRequest(req);
    if (!staff.ok) return staff.response;

    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const role = searchParams.get('role');
    if (!Number.isInteger(page) || !Number.isInteger(limit) || page < 1 || limit < 1 || limit > 100) {
      return staffError('Invalid pagination', 400);
    }

    let query = staff.access.db
      .from('booking_participants')
      .select(`
        user_id,
        name,
        email,
        role,
        created_at,
        bookings!inner (
          org_id,
          amount_total,
          payment_status
        )
      `)
      .eq('bookings.org_id', staff.access.orgId)
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (role && role !== 'all') {
      query = query.eq('role', role);
    }

    const { data: participants, error } = await query;

    if (error) {
      console.error('Error fetching users:', error);
      return staffError('Failed to fetch users', 500);
    }

    const userMap = new Map();

    participants?.forEach(participant => {
      const userId = participant.user_id;
      if (!userMap.has(userId)) {
        userMap.set(userId, {
          id: userId,
          email: participant.email,
          first_name: participant.name?.split(' ')[0],
          last_name: participant.name?.split(' ').slice(1).join(' '),
          role: participant.role,
          organization_id: staff.access.orgId,
          is_active: true,
          created_at: participant.created_at,
          total_bookings: 0,
          total_spent: 0,
          organization: {
            id: staff.access.orgId,
            name: 'Unknown'
          }
        });
      }

      const user = userMap.get(userId);
      user.total_bookings += 1;
      if (participant.bookings?.[0]?.payment_status === 'succeeded') {
        user.total_spent += participant.bookings?.[0]?.amount_total || 0;
      }
    });

    const users = Array.from(userMap.values());

    return staffJson({
      users,
      pagination: {
        page,
        limit,
        total: users.length
      }
    });
  } catch (error) {
    console.error('Error in admin users API:', error);
    return staffError('Internal server error', 500);
  }
}
