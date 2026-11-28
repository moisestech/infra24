import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { hasFabricationInternalAccess } from '@/lib/dcc/scale-up-auth'
import { ManagedQuotePilot } from '@/components/dcc/fabrication/internal/ManagedQuotePilot'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Digital Culture Center Miami',
  robots: { index: false, follow: false },
}

export default async function ManagedQuotePilotPage() {
  if (!(await hasFabricationInternalAccess())) notFound()
  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <Link href="/fabricate/internal/quote-sprint" className="text-sm text-[var(--cdc-teal)] hover:underline">← Quote sprint</Link>
      <p className="mt-8 font-mono text-xs uppercase tracking-[0.2em] text-[var(--cdc-teal)]">DCC / Fabricate / Staff pilot</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">One request. A local production network.</h1>
      <p className="mt-4 max-w-2xl text-neutral-600 dark:text-neutral-400">Validate whether a real project can move from a qualified inquiry to a paid, delivered job with protected operator compensation and sustainable DCC coordination.</p>
      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {['01 · Scope the request', '02 · Confirm supplier pricing', '03 · Review client quote'].map(step => (
          <div key={step} className="rounded-xl border border-[var(--cdc-border)] p-4 text-sm font-medium">{step}</div>
        ))}
      </div>
      <ManagedQuotePilot />
      <section className="mt-12 border-t border-[var(--cdc-border)] pt-8">
        <h2 className="text-xl font-semibold">Evidence of a completed pilot</h2>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">A quote is not revenue. Record each milestone in the existing Jobs & Quotes workflow, not in this worksheet.</p>
        <ol className="mt-4 grid list-decimal gap-2 pl-5 text-sm sm:grid-cols-2">
          {['Scoped request and file permission','Written supplier quote and availability','Client acceptance of fixed scope and price','Payment verified in accounting','Operator paid and work delivered','Actual margin, founder time and documentation consent'].map(item => <li key={item}>{item}</li>)}
        </ol>
      </section>
      <p className="mt-8 text-xs text-neutral-500">Free community participation remains separate from optional paid production. No payment, assignment, booking, quote issuance or data persistence occurs here.</p>
    </main>
  )
}
