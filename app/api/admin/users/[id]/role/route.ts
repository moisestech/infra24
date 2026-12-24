import { NextRequest } from 'next/server';
import { requireStaffFromRequest, staffError, staffJson } from '@/lib/security/require-staff-from-request';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const staff = await requireStaffFromRequest(req);
    if (!staff.ok) return staff.response;

    const { id: userId } = params;
    const { role } = await req.json();

    if (!userId) {
      return staffError('User ID is required', 400);
    }

    if (!role) {
      return staffError('Role is required', 400);
    }

    const validRoles = ['public', 'member', 'resident_artist', 'staff', 'admin'];
    if (!validRoles.includes(role)) {
      return staffError(`Invalid role. Must be one of: ${validRoles.join(', ')}`, 400);
    }

    const { data: orgBookings, error: bookingError } = await staff.access.db
      .from('bookings')
      .select('id')
      .eq('org_id', staff.access.orgId);

    if (bookingError) {
      return staffError('Failed to update user role', 500);
    }

    const bookingIds = (orgBookings || []).map((booking) => booking.id);
    if (bookingIds.length === 0) {
      return staffJson({
        message: 'User role updated successfully',
        updated_participants: []
      });
    }

    const { data, error } = await staff.access.db
      .from('booking_participants')
      .update({
        role: role,
        updated_at: new Date().toISOString()
      })
      .eq('user_id', userId)
      .in('booking_id', bookingIds)
      .select();

    if (error) {
      console.error('Error updating user role:', error);
      return staffError('Failed to update user role', 500);
    }

    return staffJson({
      message: 'User role updated successfully',
      updated_participants: data
    });
  } catch (error) {
    console.error('Error in user role update API:', error);
    return staffError('Internal server error', 500);
  }
}
