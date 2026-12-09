import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { OperationsWorkspace } from '@/components/ops/OperationsWorkspace'

export default async function InstitutionalOperationsPage({
  params,
}: {
  params: { slug: string }
}) {
  const { userId } = await auth()
  if (!userId) {
    redirect(`/sign-in?redirect_url=/o/${params.slug}/operations`)
  }

  return <OperationsWorkspace slug={params.slug} />
}
