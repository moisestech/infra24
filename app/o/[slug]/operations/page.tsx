import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { OPS_BUILD } from '@/lib/ops/build-info'
import { OperationsWorkspace } from '@/components/ops/OperationsWorkspace'

export default async function InstitutionalOperationsPage(
  props: {
    params: Promise<{ slug: string }>
  }
) {
  const params = await props.params;
  const { userId } = await auth()
  if (!userId) {
    redirect(`/sign-in?redirect_url=/o/${params.slug}/operations`)
  }

  const commit = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GIT_COMMIT || OPS_BUILD.commit
  const environment = process.env.VERCEL_ENV || OPS_BUILD.environment
  return <OperationsWorkspace slug={params.slug} commit={commit} environment={environment} />
}
