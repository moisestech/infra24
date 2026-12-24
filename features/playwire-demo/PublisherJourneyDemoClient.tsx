'use client'

import dynamic from 'next/dynamic'

const PublisherJourneyDemo = dynamic(
  () => import('@/features/playwire-demo/PublisherJourneyDemo').then((m) => m.PublisherJourneyDemo),
  { ssr: false }
)

export function PublisherJourneyDemoClient() {
  return <PublisherJourneyDemo />
}
