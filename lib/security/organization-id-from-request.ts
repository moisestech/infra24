type OrgParams = { orgId?: string } | Promise<{ orgId?: string }> | undefined

export async function organizationIdFromRequest(
  request: Request,
  context?: { params?: OrgParams }
): Promise<string | undefined> {
  const params = context?.params ? await context.params : undefined
  if (params?.orgId) return params.orgId

  const { searchParams } = new URL(request.url)
  return searchParams.get('org_id') || searchParams.get('orgId') || undefined
}
