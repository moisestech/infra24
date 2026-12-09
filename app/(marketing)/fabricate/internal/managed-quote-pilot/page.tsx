import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { hasFabricationInternalAccess } from '@/lib/dcc/scale-up-auth'
import { ManagedQuotePilot } from '@/components/dcc/fabrication/internal/ManagedQuotePilot'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'DCC | Managed fabrication quote pilot',
  description: 'Internal fabrication quote proof of concept. Not an issued proposal.',
  robots: { index: false, follow: false },
}

const scoping = [
  { title: 'Object / use', detail: 'Product, prototype, sculpture, installation or other deliverable; intended use and any safety requirements.' },
  { title: 'Source materials', detail: 'Photos, sketches, CAD files, dimensions, scale and fabrication rights; file review must remain in the approved private workflow.' },
  { title: 'Production specs', detail: 'Quantity, materials, finish, tolerance, color, assembly and installation constraints.' },
  { title: 'Delivery', detail: 'Desired date, destination, packaging, transport and site access.' },
  { title: 'Approvals', detail: 'Technical feasibility, proposed operator, revisions, acceptance criteria and client sign-off.' },
] as const

const milestones = [
  ['01','Inquiry','Confirm contact channel, intended outcome and whether the client already has a usable file.'],
  ['02','Scope','Collect dimensions, references, production constraints and written authorization for files.'],
  ['03','Source','Obtain supplier capacity, itemized written cost, inclusions, exclusions and schedule.'],
  ['04','Quote','Review client price, DCC economics, contingencies, terms, taxes and acceptance conditions.'],
  ['05','Produce','After signed approval and verified payment, assign the operator through Fabrication OS.'],
  ['06','Document','Reconcile actual costs, payout, delivery, founder hours and optional documentation consent.'],
] as const

function Missing({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200">{children}</span>
}

export default async function ManagedQuotePilotPage() {
  if (!(await hasFabricationInternalAccess())) notFound()
  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/fabricate/internal/quote-sprint" className="text-sm text-[var(--cdc-teal)] underline-offset-4 hover:underline">← Internal quote sprint</Link>
        <span className="rounded-full border border-[var(--cdc-border)] px-3 py-1 font-mono text-[10px] uppercase tracking-widest">Internal · noindex · not issued</span>
      </div>

      <header className="mt-12 max-w-4xl">
        <p className="font-mono text-xs uppercase tracking-[0.23em] text-[var(--cdc-teal)]">Digital Culture Center Miami / Fabricate / Pilot 01</p>
        <h1 className="mt-4 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">From a request to a real object.</h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-neutral-600 dark:text-neutral-400">A bespoke, managed fabrication proposal workflow connecting creative needs with local production capabilities. This pilot tests the value DCC can create for the client, the fabricator and the wider network.</p>
      </header>

      <section className="mt-12 grid gap-4 border-y border-[var(--cdc-border)] py-7 sm:grid-cols-3" aria-label="Pilot status">
        <div><p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">Client context</p><p className="mt-2 text-sm font-medium">Anthony · contact validation pending</p><p className="mt-1 text-xs text-neutral-500">Identity and project relationship not confirmed</p></div>
        <div><p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">Scope</p><div className="mt-2"><Missing>Awaiting references and dimensions</Missing></div></div>
        <div><p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">Commercial stage</p><div className="mt-2"><Missing>No supplier or client quote issued</Missing></div></div>
      </section>

      <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(270px,1fr)]">
        <section>
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--cdc-teal)]">01 / Discovery</p>
          <h2 className="mt-2 text-2xl font-semibold">What are we making?</h2>
          <p className="mt-3 text-sm leading-6 text-neutral-600 dark:text-neutral-400">The deliverable must be defined by the client before DCC chooses fabrication methods or commits to a price. Unknowns are deliberately shown as unknown.</p>
          <div className="mt-7 divide-y divide-[var(--cdc-border)] rounded-2xl border border-[var(--cdc-border)]">
            {scoping.map(({ title, detail }) => (
              <div key={title} className="grid gap-2 p-4 sm:grid-cols-[9rem_1fr] sm:p-5">
                <p className="text-sm font-semibold">{title}</p>
                <div><p className="text-sm leading-6 text-neutral-600 dark:text-neutral-400">{detail}</p><p className="mt-2 text-xs text-amber-700 dark:text-amber-400">To confirm with client</p></div>
              </div>
            ))}
          </div>
        </section>
        <aside className="rounded-2xl bg-neutral-100 p-6 dark:bg-neutral-900">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--cdc-teal)]">The DCC advantage</p>
          <h2 className="mt-3 text-2xl font-semibold">One point of contact. A network of capabilities.</h2>
          <p className="mt-4 text-sm leading-6 text-neutral-600 dark:text-neutral-400">Rather than asking a creative practitioner to source machines, operators and specialist vendors independently, DCC coordinates feasibility, fabrication and delivery.</p>
          <div className="mt-6 space-y-4">
            {[
              ['Client','Defines the intended result and approves price and deliverables.'],
              ['Fabrication partner','Provides documented capacity, schedule and direct production quote.'],
              ['DCC','Scopes, matches, coordinates, reviews and supports delivery.'],
            ].map(([title,detail]) => (
              <div key={title} className="border-t border-[var(--cdc-border)] pt-3"><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{detail}</p></div>
            ))}
          </div>
        </aside>
      </div>

      <section className="mt-16">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--cdc-teal)]">02 / Production pathway</p>
        <h2 className="mt-2 text-2xl font-semibold">A traceable six-stage workflow.</h2>
        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {milestones.map(([number,title,detail]) => (
            <div key={number} className="rounded-2xl border border-[var(--cdc-border)] p-5">
              <p className="font-mono text-sm text-[var(--cdc-teal)]">{number}</p>
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-neutral-600 dark:text-neutral-400">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--cdc-teal)]">03 / Quote economics</p>
        <h2 className="mt-2 text-2xl font-semibold">Transparent to the client. Sustainable for the network.</h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-neutral-600 dark:text-neutral-400">The customer-facing quote will show agreed deliverables, total price, payment terms and exclusions, not private operator compensation or internal margin. The worksheet below is staff-only, uses hypothetical inputs until costs are evidenced, and creates no invoices.</p>
        <ManagedQuotePilot />
      </section>

      <section className="mt-16 grid gap-8 border-t border-[var(--cdc-border)] pt-10 lg:grid-cols-2">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--cdc-teal)]">04 / Release gates</p>
          <h2 className="mt-2 text-2xl font-semibold">Before a fixed proposal.</h2>
          <ul className="mt-5 list-disc space-y-3 pl-5 text-sm leading-6 text-neutral-600 dark:text-neutral-400">
            <li>Client details and permission to use supplied references confirmed.</li>
            <li>Dimensions, quantity, tolerances, finish and acceptable substitutions approved.</li>
            <li>Written operator/supplier quote, availability and revision bounds verified.</li>
            <li>Production risks, handling, shipping and turnaround verified.</li>
            <li>Client price, direct costs, taxes, contingency and payout reviewed.</li>
            <li>Quote validity, deposit, cancellation, intellectual property and acceptance terms agreed.</li>
          </ul>
        </div>
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--cdc-teal)]">05 / Evidence</p>
          <h2 className="mt-2 text-2xl font-semibold">What would prove the model?</h2>
          <ul className="mt-5 list-disc space-y-3 pl-5 text-sm leading-6 text-neutral-600 dark:text-neutral-400">
            <li>Verified inquiry converted to a client-approved and paid job.</li>
            <li>Fabricator receives agreed compensation after actual delivery.</li>
            <li>DCC records true contribution after direct costs and payment fees.</li>
            <li>Founder coordination hours measured against the existing internal warning threshold.</li>
            <li>Optional portfolio evidence collected only with explicit documentation permission.</li>
            <li>Repeatability assessed without requiring paid membership.</li>
          </ul>
        </div>
      </section>

      <footer className="mt-14 rounded-2xl border border-[var(--cdc-border)] p-6">
        <p className="text-sm font-semibold">Operating boundary</p>
        <p className="mt-2 text-sm leading-6 text-neutral-600 dark:text-neutral-400">This is a staff-only scoping and business-model pilot, not a public customer acceptance surface. Existing DCC Jobs & Quotes remains the operational record; QuickBooks remains accounting authority once used. No project files, addresses, financial records, passwords or client communications are stored in this page. Quotes, machine booking, production work and payments require separate verified action.</p>
      </footer>
    </main>
  )
}
