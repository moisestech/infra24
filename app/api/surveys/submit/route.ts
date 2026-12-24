import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSupabaseAdmin } from '@/lib/supabase'
import { requireOrganizationStaff } from '@/lib/security/require-organization-staff'
import { isUuid, PRIVATE_NO_STORE } from '@/lib/security/booking-response'

export const dynamic = 'force-dynamic'

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: PRIVATE_NO_STORE })
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

async function resolveOrganizationId(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  organizationId: unknown
): Promise<string | null> {
  if (typeof organizationId !== 'string' || !organizationId.trim()) return null
  const value = organizationId.trim()
  if (isUuid(value)) return value

  const { data, error } = await supabase
    .from('organizations')
    .select('id')
    .eq('slug', value)
    .maybeSingle()

  if (error || !data?.id || !isUuid(data.id)) return null
  return data.id
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return json({ error: 'Authentication required' }, 401)
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json({ error: 'Invalid JSON body' }, 400)
    }

    if (!isPlainObject(body)) {
      return json({ error: 'Invalid JSON body' }, 400)
    }

    const surveyId = body.surveyId
    const organizationId = body.organizationId
    const responses = body.responses

    if (!isUuid(surveyId)) {
      return json({ error: 'A valid survey ID is required' }, 400)
    }
    if (!isPlainObject(responses) || Object.keys(responses).length === 0) {
      return json({ error: 'Responses are required' }, 400)
    }

    const supabase = getSupabaseAdmin()
    const resolvedOrgId = await resolveOrganizationId(supabase, organizationId)
    if (!resolvedOrgId) {
      return json({ error: 'A valid organization ID is required' }, 400)
    }

    const { data: survey, error: surveyError } = await supabase
      .from('submission_forms')
      .select('id, title, org_id, type, is_public, is_active, max_submissions_per_user, submission_deadline')
      .eq('id', surveyId)
      .eq('type', 'survey')
      .maybeSingle()

    if (surveyError || !survey) {
      return json({ error: 'Survey not found' }, 404)
    }

    if (survey.org_id !== resolvedOrgId) {
      return json({ error: 'Survey not found' }, 404)
    }

    if (survey.is_public !== true) {
      const access = await requireOrganizationStaff(survey.org_id)
      if (!access.ok) {
        return json({ error: access.error }, access.status)
      }
    }

    if (survey.is_active === false) {
      return json({ error: 'Survey is not active' }, 400)
    }

    if (survey.submission_deadline && new Date() > new Date(survey.submission_deadline)) {
      return json({ error: 'Submission deadline has passed' }, 400)
    }

    if (survey.max_submissions_per_user) {
      const { count } = await supabase
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('form_id', surveyId)
        .eq('user_id', userId)

      if (count && count >= survey.max_submissions_per_user) {
        return json({ error: 'Maximum submissions per user exceeded' }, 400)
      }
    }

    const metadata = isPlainObject(body.metadata) ? body.metadata : {}
    const { data: submission, error: insertError } = await supabase
      .from('submissions')
      .insert({
        org_id: survey.org_id,
        form_id: survey.id,
        user_id: userId,
        title: typeof survey.title === 'string' && survey.title.trim() ? survey.title : 'Survey response',
        content: responses,
        metadata,
        status: 'submitted',
        submitted_at: new Date().toISOString(),
      })
      .select('id, status')
      .single()

    if (insertError || !submission?.id) {
      console.error('Error creating survey submission')
      return json({ error: 'Failed to submit survey' }, 500)
    }

    return json({ id: submission.id, status: submission.status || 'submitted' }, 201)
  } catch {
    console.error('Error in survey submit API')
    return json({ error: 'Internal server error' }, 500)
  }
}
