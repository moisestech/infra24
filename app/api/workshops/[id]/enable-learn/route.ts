import { NextRequest, NextResponse } from 'next/server';
import { requireWorkshopStaff } from '@/lib/security/require-workshop-staff';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await requireWorkshopStaff(id);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { data, error } = await access.db
      .from('workshops')
      .update({
        has_learn_content: true,
        course_available: true,
        estimated_learn_time: 180,
        learn_difficulty: 'beginner',
        learn_prerequisites: ['No prior experience required', 'Basic computer skills helpful'],
        learn_materials: ['Laptop or tablet', 'Notebook and pen', 'Internet connection']
      })
      .eq('id', access.workshopId)
      .eq('organization_id', access.orgId)
      .select()
      .single();

    if (error) {
      console.error('Error updating workshop:', error);
      return NextResponse.json({ error: 'Failed to update workshop' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      workshop: data
    });
  } catch (error) {
    console.error('Error in enable-learn API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
