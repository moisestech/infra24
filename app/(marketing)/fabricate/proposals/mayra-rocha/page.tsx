import type { Metadata } from 'next'
import Link from 'next/link'
import { ProposalChrome } from '@/components/dcc/fabrication/proposal/ProposalChrome'
import { ProposalHero, ProposalSection } from '@/components/dcc/fabrication/proposal/modules'
import { hasFabricateProposalsAccess, proposalPageMetadata } from '@/lib/dcc/fabrication/proposal-auth'
import { MayraFabricationIntake } from '@/components/dcc/fabrication/proposal/MayraFabricationIntake'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return proposalPageMetadata({
    title: 'Mayra Rocha — DCC Fabrication Connection',
    description: 'Private project-discovery and quote review workspace. Scope and pricing require confirmation.',
  })
}

const stages = [
  { title: 'Understand', detail: 'Share the creative goal, dimensions, photos or sketches, material preferences and delivery needs.' },
  { title: 'Connect', detail: 'DCC identifies appropriate fabrication expertise and checks technical feasibility and capacity.' },
  { title: 'Quote', detail: 'A documented proposal specifies deliverables, price, timeline, payment terms and exclusions for your review.' },
  { title: 'Produce', detail: 'Only after explicit approval and payment confirmation can production be scheduled.' },
] as const

export default async function MayraRochaFabricationProposal() {
  if (!(await hasFabricateProposalsAccess())) return null

  return (
    <ProposalChrome>
      <ProposalHero
        kicker="DCC Miami / Fabricate / Private project workspace"
        title="Hello, Mayra. Let’s make something possible."
        dek="A dedicated place to understand your project, see how DCC connects you with local creative production capabilities, and receive a clear quote once we have confirmed the technical requirements."
      >
        <div className="flex flex-wrap gap-3">
          <a href="#quote" className="inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">
            Review quote status
          </a>
          <a href="#details" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">
            Tell us about your project
          </a>
        </div>
        <p className="text-xs leading-relaxed text-neutral-500">
          This is a private discovery workspace, not an accepted order or an issued invoice.
          No equipment or production partner is committed at this stage.
        </p>
      </ProposalHero>

      <ProposalSection id="connection" kicker="01 / Connection" title="A local network, one point of contact">
        <p>
          DCC Miami connects artists, designers, makers and people with ideas to a distributed
          network of digital fabrication and technical capabilities. Your project is scoped
          with you first. Then DCC can help identify the right process, collaborators and
          next steps without requiring you to know which machine or specialist to choose.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['You', 'Share the outcome you want and review every decision.'],
            ['DCC', 'Coordinate discovery, production options and the proposal.'],
            ['Fabrication partner', 'Provide verified capabilities, pricing and delivery capacity.'],
          ].map(([label, detail]) => (
            <div key={label} className="rounded-2xl border border-[var(--cdc-border)] p-4">
              <h3 className="font-semibold text-neutral-900 dark:text-neutral-100">{label}</h3>
              <p className="mt-2 text-sm">{detail}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          The current introduction is a starting point, not a confirmed production assignment
          or a commitment by any institution or fabrication operator.
        </p>
      </ProposalSection>

      <ProposalSection id="process" kicker="02 / Process" title="From concept to completion">
        <div className="grid gap-3 sm:grid-cols-2">
          {stages.map((stage, i) => (
            <div key={stage.title} className="rounded-2xl border border-[var(--cdc-border)] p-4">
              <p className="font-mono text-xs text-[var(--cdc-teal)]">0{i + 1}</p>
              <h3 className="mt-2 text-base font-semibold text-neutral-900 dark:text-neutral-100">{stage.title}</h3>
              <p className="mt-2 text-sm">{stage.detail}</p>
            </div>
          ))}
        </div>
      </ProposalSection>

      <ProposalSection id="quote" kicker="03 / Proposal" title="Your quote">
        <div className="rounded-2xl border border-[var(--cdc-border)] bg-neutral-50 p-5 dark:bg-neutral-900/40">
          <span className="inline-flex rounded-full border border-amber-300 px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-amber-900 dark:text-amber-200">
            Awaiting scope and supplier confirmation
          </span>
          <p className="mt-4 text-3xl font-semibold text-neutral-900 dark:text-neutral-100">
            Quote pending
          </p>
          <p className="mt-3 text-sm">
            A fixed amount has not yet been issued. After reviewing your references,
            dimensions, materials, quantity and timing, we can prepare a client-facing
            quote that identifies the agreed deliverable, production scope, timeline,
            total price, deposit if applicable, and what is excluded.
          </p>
          <p className="mt-3 text-xs text-neutral-500">
            No estimated prices are represented as supplier offers. Internal coordination
            economics, partner payout and supplier-only information are not shown here.
          </p>
        </div>
      </ProposalSection>

      <ProposalSection id="details" kicker="04 / Your input" title="Tell us more">
        <p>
          Submit the information you have now. It is okay to be unsure about materials or
          fabrication methods. Your answers go through the existing DCC fabrication inquiry
          workflow for staff review.
        </p>
        <MayraFabricationIntake />
      </ProposalSection>

      <ProposalSection id="account" kicker="05 / Stay connected" title="Create your DCC account">
        <p>
          You can also create a DCC account to connect with the wider network. Account
          creation is voluntary and is separate from submitting a fabrication inquiry.
          A DCC account alone does not authorize public listing, project publication,
          marketing messages or sharing private files with other members.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/sign-up" className="inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">
            Create an account
          </Link>
          <Link href="/sign-in" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">
            Already have an account? Sign in
          </Link>
        </div>
      </ProposalSection>
      <p className="mt-12 text-xs leading-relaxed text-neutral-500">
        Private client brief. Free community participation remains separate from optional
        paid fabrication services. DCC reviews submissions before quoting, booking or
        assigning production.
      </p>
    </ProposalChrome>
  )
}
