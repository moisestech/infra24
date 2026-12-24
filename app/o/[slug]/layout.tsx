import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isValidTenantSlug } from '@/lib/tenant-host'

export const dynamic = 'force-dynamic'

export default async function OrganizationSlugLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  if (!isValidTenantSlug(slug)) {
    notFound()
  }

  const supabase = createClient()
  const { data, error } = await supabase
    .from('organizations')
    .select('slug, is_active')
    .eq('slug', slug)
    .maybeSingle()

  if (error || !data || data.is_active === false) {
    notFound()
  }

  return children
}
