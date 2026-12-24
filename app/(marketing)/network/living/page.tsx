import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/marketing/cdc/Breadcrumbs';
import { EraPill } from '@/components/era/EraPill';
import { GraphExplorerClient } from '@/components/marketing/dcc-network/GraphExplorerClient';
import { cdcPageMetadata } from '@/lib/cdc/metadata';
import { getCdcBreadcrumbs } from '@/lib/cdc/routes';

const path = '/network/living';

export const metadata: Metadata = cdcPageMetadata(path);

export default function NetworkLivingPage() {
  const crumbs = getCdcBreadcrumbs(path);

  return (
    <div className="bg-neutral-950 text-neutral-100">
      <div className="mx-auto max-w-7xl px-4 pb-6 pt-10 sm:px-6 lg:px-8">
        <EraPill tone="onDark" className="mb-4" />
        {crumbs.length > 0 ? <Breadcrumbs items={crumbs} className="mb-6 text-neutral-400" /> : null}
        <header className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--cdc-teal)]">
            Miami cultural field
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white md:text-4xl">Living network</h1>
          <p className="mt-3 text-sm leading-relaxed text-neutral-400">
            Search, filter, and inspect the CRM-backed graph. Edge weight and opacity reflect interactions and
            recency — not decoration.
          </p>
          <p className="mt-4 text-sm text-neutral-500">
            Prefer the lighter explorer UI?{' '}
            <Link href="/network" className="font-medium text-[var(--cdc-teal)] underline-offset-4 hover:underline">
              Open network explorer
            </Link>
            . Want the 3D field map?{' '}
            <Link href="/network/immersive" className="font-medium text-[var(--cdc-teal)] underline-offset-4 hover:underline">
              Open immersive view
            </Link>
            .
          </p>
        </header>
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-6">
          <GraphExplorerClient surface="explorer" mode="combined" visibility="public" className="text-neutral-100" />
        </div>
      </div>
    </div>
  );
}
