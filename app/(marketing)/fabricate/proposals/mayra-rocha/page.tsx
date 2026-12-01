import type { Metadata } from 'next'
import Link from 'next/link'
import { ProposalChrome } from '@/components/dcc/fabrication/proposal/ProposalChrome'
import { ProposalHero, ProposalSection } from '@/components/dcc/fabrication/proposal/modules'
import { hasFabricateProposalsAccess, proposalPageMetadata } from '@/lib/dcc/fabrication/proposal-auth'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return proposalPageMetadata({
    title: 'Mayra Rocha — DCC Miami Commercial Validation Brief',
    description: 'A private DCC fabrication business-model and referral feedback brief. No institutional commitment or quote.',
  })
}

const steps = [
  ['01', 'Qualified request', 'A maker, artist, designer or organization brings a real project, with or without a production-ready file.'],
  ['02', 'Scope and source', 'DCC clarifies the deliverable and identifies a local fabricator with documented capability and capacity.'],
  ['03', 'Review the quote', 'The client sees an itemized, fixed proposal after supplier validation, including scope, exclusions and terms.'],
  ['04', 'Deliver and learn', 'Only accepted, paid and delivered work counts as evidence of sustainable commercial activity.'],
] as const

export default async function MayraRochaCommercialValidationBrief() {
  if (!(await hasFabricateProposalsAccess())) return null
  return (
    <ProposalChrome>
      <ProposalHero
        kicker="Digital Culture Center Miami / Private collaboration brief"
        title="From a creative network to tangible local opportunities."
        dek="Mayra, this is an early look at how we're translating the DCC community into optional paid fabrication services while keeping community participation free. We'd value your perspective as we test the model."
      >
        <div className="flex flex-wrap gap-3">
          <a href="#pilot" className="inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">Explore the pilot</a>
          <a href="#feedback" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">Share feedback</a>
        </div>
        <p className="text-xs text-neutral-500">Exploratory conversation only. No offer, vendor quote, client engagement or partnership by Mayra, Scale Up Miami or The Idea Center is asserted.</p>
      </ProposalHero>

      <ProposalSection id="relationship" kicker="01 / Existing connection" title="Building on our Scale Up conversations">
        <p>
          We've valued the opportunity to take part in Scale Up Miami Cohort 16, including
          our coaching conversations and the business-development work we've been doing
          through the program. We're applying that perspective to DCC's next operational
          question: can a distributed creative community consistently create and deliver
          paid projects for members without restricting its free commons?
        </p>
        <p>Our current growth goal is 300 members by March 20, 2027. Commercial projects are a separate experiment, not a requirement for anyone to participate in the community.</p>
      </ProposalSection>

      <ProposalSection id="pilot" kicker="02 / Business model" title="What we are validating">
        <div className="grid gap-3 sm:grid-cols-2">
          {steps.map(([number,title,detail]) => (
            <div key={number} className="rounded-2xl border border-[var(--cdc-border)] p-5">
              <p className="font-mono text-xs text-[var(--cdc-teal)]">{number}</p>
              <h3 className="mt-2 font-semibold">{title}</h3>
              <p className="mt-2 text-sm">{detail}</p>
            </div>
          ))}
        </div>
        <p>Our early pricing hypothesis compares a low-touch coordination percentage with a managed-production model that accounts for actual staff time, supplier cost, payment processing and risk. Neither is a universal published fee.</p>
      </ProposalSection>

      <ProposalSection id="quote" kicker="03 / Quote demonstration" title="A real quote, when the information is ready">
        <div className="rounded-2xl border border-[var(--cdc-border)] bg-neutral-50 p-5 dark:bg-neutral-900/40">
          <p className="font-mono text-xs uppercase tracking-widest text-neutral-500">Client proposal template / not issued</p>
          <p className="mt-3 text-2xl font-semibold">Quote pending</p>
          <p className="mt-3">An inquiry can progress to a verified supplier estimate, then a client-facing price, scope, schedule, exclusions and acceptance terms. This brief does not represent a priced order, received payment or an accepted job.</p>
        </div>
        <p className="text-sm">The next proof point is one project that produces a client-approved quote, a paid production partner, a delivered object and recorded coordination economics.</p>
      </ProposalSection>

      <ProposalSection id="feedback" kicker="04 / Your perspective" title="What would make this more useful?">
        <p>We would particularly appreciate input on customer discovery, sustainable unit economics, referrals to entrepreneurs with fabrication needs, and the right next milestone to demonstrate traction.</p>
        <div className="flex flex-wrap gap-3">
          <a href="mailto:connect@mayrarocha.com?subject=DCC%20Miami%20fabrication%20pilot%20feedback" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-medium">Continue our conversation by email</a>
          <Link href="/fabricate/start" className="inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">Refer a project inquiry</Link>
        </div>
        <p className="text-xs text-neutral-500">The inquiry form is available for anyone with an actual project. It does not create a membership account automatically.</p>
      </ProposalSection>

      <ProposalSection id="account" kicker="05 / Optional connection" title="Explore the DCC network">
        <p>Mayra or other collaborators can choose to create a DCC account independently. Signup is optional and does not imply endorsement or agreement to public listing.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/sign-up" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">Create an account</Link>
          <Link href="/fabricate" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">Explore fabrication services</Link>
        </div>
      </ProposalSection>
    </ProposalChrome>
  )
}
