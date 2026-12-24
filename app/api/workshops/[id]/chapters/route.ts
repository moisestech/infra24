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

    const { chapters } = await request.json();
    if (!Array.isArray(chapters)) {
      return NextResponse.json({ error: 'chapters must be an array' }, { status: 400 });
    }

    const { data, error } = await access.db
      .from('chapters')
      .insert(chapters.map((chapter: Record<string, unknown>) => ({
        title: chapter.title,
        description: chapter.description,
        chapter_slug: chapter.chapter_slug,
        order_index: chapter.order_index,
        estimated_time: chapter.estimated_time,
        workshop_id: access.workshopId
      })))
      .select();

    if (error) {
      console.error('Error creating chapters:', error);
      return NextResponse.json({ error: 'Failed to create chapters' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      chapters: data
    });
  } catch (error) {
    console.error('Error in chapters API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
