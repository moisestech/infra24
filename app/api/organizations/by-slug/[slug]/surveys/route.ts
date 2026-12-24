import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { optionalOrganizationStaff } from '@/lib/security/optional-organization-staff'

export const dynamic = 'force-dynamic';

function toCatalogSurvey(row: Record<string, unknown>) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.is_active === false ? 'inactive' : 'active',
    is_public: row.is_public === true,
    requires_authentication: row.requires_authentication === true,
    survey_schema: row.form_schema || {},
    settings: row.submission_settings || {},
    category: row.category || null,
    type: row.type || 'survey',
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params
    if (!slug) {
      return NextResponse.json({ error: 'Organization slug is required' }, { status: 400 })
    }

    const supabase = createClient()

    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, slug')
      .eq('slug', slug)
      .maybeSingle()

    if (orgError) {
      console.error('Error loading organization for surveys:', orgError)
      return NextResponse.json({ error: 'Failed to fetch surveys' }, { status: 500 })
    }

    if (!organization) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    const { data: surveys, error: surveysError } = await supabase
      .from('submission_forms')
      .select(`
        id,
        title,
        description,
        type,
        category,
        form_schema,
        submission_settings,
        is_public,
        requires_authentication,
        is_active,
        created_at,
        updated_at
      `)
      .eq('org_id', organization.id)
      .eq('type', 'survey')
      .eq('is_active', true)
      .order('created_at', { ascending: false })

    if (surveysError) {
      console.error('Error fetching surveys:', surveysError)
      return NextResponse.json({ error: 'Failed to fetch surveys' }, { status: 500 })
    }

    const staff = await optionalOrganizationStaff(organization.id)
    const visible = staff.ok
      ? (surveys || [])
      : (surveys || []).filter((survey) => survey.is_public === true)

    return NextResponse.json({
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug
      },
      surveys: visible.map((survey) => toCatalogSurvey(survey as Record<string, unknown>))
    })

  } catch (error) {
    console.error('Error in surveys API:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
