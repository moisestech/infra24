import type { Metadata } from 'next'
import Link from 'next/link'
import { ProposalChrome } from '@/components/dcc/fabrication/proposal/ProposalChrome'
import { ProposalHero, ProposalSection } from '@/components/dcc/fabrication/proposal/modules'
import { hasFabricateProposalsAccess, proposalPageMetadata } from '@/lib/dcc/fabrication/proposal-auth'
import { MayraFabricationIntake } from '@/components/dcc/fabrication/proposal/MayraFabricationIntake'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return proposalPageMetadata({
    title: 'Anthony — Custom Table Project | DCC Miami',
    description: 'Private maker brief for Anthony Magnetti about a client custom table. Scope, dimensions and price pending client and supplier review.',
  })
}

export default async function AnthonyCustomTableProposal() {
  if (!(await hasFabricateProposalsAccess())) return null
  return (
    <ProposalChrome>
      <ProposalHero
        kicker="Digital Culture Center Miami / Fabricate / Custom furniture"
        title="Anthony, here’s the client brief for the custom table."
        dek="This page is for you as the maker. Use it to capture what the client wants, review how you might fabricate it, and prepare a quote. It is not a page for the client."
      >
        <div className="flex flex-wrap gap-3">
          <a href="#details" className="inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">Share project details</a>
          <a href="#quote" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">See quote status</a>
        </div>
        <p className="text-xs text-neutral-500">Early project discovery. No dimensions, materials, production assignment or fixed price have been approved.</p>
      </ProposalHero>
      <ProposalSection id="project" kicker="01 / The object" title="Custom table — initial brief">
        <p>A custom table is the starting project direction. Before you recommend a fabrication path, capture the client’s intended use, approximate dimensions, aesthetic references, preferred materials, quantity and timing.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['Use and shape','Dining, coffee, display or another use; desired silhouette and references.'],
            ['Scale','Width, depth, height, number of units and any access constraints.'],
            ['Material and finish','Wood, metal, composite, hybrid production, color and surface finish preferences.'],
            ['Practical requirements','Load, stability, assembly, transport and intended delivery location.'],
          ].map(([title,detail]) => (
            <div key={title} className="rounded-2xl border border-[var(--cdc-border)] p-4">
              <h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm">{detail}</p>
            </div>
          ))}
        </div>
        <p>These are discovery questions, not confirmed requirements or a representation of engineering or structural approval.</p>
      </ProposalSection>
      <ProposalSection id="connection" kicker="02 / Your role" title="You are the maker. The client directs the brief.">
        <p>The client brings the design intent. You develop the fabrication path with DCC. Depending on the final brief, the work may need CAD development, prototyping, cutting, joining, finishing and assembly. The actual production path will be confirmed after feasibility review.</p>
        <p>No machine, vendor slot, or deadline is committed to you at this stage.</p>
      </ProposalSection>
      <ProposalSection id="quote" kicker="03 / Commercial proposal" title="Quote for the client">
        <div className="rounded-2xl border border-[var(--cdc-border)] bg-neutral-50 p-5 dark:bg-neutral-900/40">
          <p className="font-mono text-xs uppercase tracking-widest text-neutral-500">Pending / No supplier-confirmed price</p>
          <p className="mt-3 text-3xl font-semibold">Quote pending</p>
          <p className="mt-3">Once you and the client agree on dimensions, scope and finish, DCC can source production pricing and share the full deliverable, total client price, lead time, exclusions and payment conditions for the client’s approval.</p>
          <p className="mt-3 text-xs text-neutral-500">No payment, quote acceptance or production reservation is enabled here.</p>
        </div>
      </ProposalSection>
      <ProposalSection id="details" kicker="04 / Client input" title="What we still need from the client">
        <p>Record what the client has already shared about the table. Add reference links if they provided any. Submissions use DCC's existing inquiry workflow and are reviewed by a person before a quote is issued.</p>
        <MayraFabricationIntake />
      </ProposalSection>
      <ProposalSection id="account" kicker="05 / Optional connection" title="Create a DCC account">
        <p>You can also join the broader DCC network if you'd like. This is optional and separate from requesting a quote or sharing project details.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/sign-up" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">Create an account</Link>
          <Link href="/fabricate" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">Explore DCC Fabricate</Link>
        </div>
      </ProposalSection>
    </ProposalChrome>
  )
}
