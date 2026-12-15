import type { Metadata } from 'next'
import Link from 'next/link'
import { ProposalChrome } from '@/components/dcc/fabrication/proposal/ProposalChrome'
import { ProposalHero, ProposalSection } from '@/components/dcc/fabrication/proposal/modules'
import { hasFabricateProposalsAccess, proposalPageMetadata } from '@/lib/dcc/fabrication/proposal-auth'
import { MayraFabricationIntake } from '@/components/dcc/fabrication/proposal/MayraFabricationIntake'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return proposalPageMetadata({
    title: 'Anthony — Custom Table Making Plan | DCC Miami',
    description: 'Private maker brief for Anthony Magnetti. His time and material notes stay separate from the client quote.',
  })
}

export default async function AnthonyCustomTableProposal() {
  if (!(await hasFabricateProposalsAccess())) return null
  return (
    <ProposalChrome>
      <ProposalHero
        kicker="Digital Culture Center Miami / Fabricate / Custom furniture"
        title="Anthony, your making plan for the custom table."
        dek="This page is for you. Your time and material notes stay here. What we show the client is separate: the table, the finish she chooses, and you as the maker. Dimensions, a photograph, and the deadline are still open."
      >
        <div className="flex flex-wrap gap-3">
          <a href="#budget" className="inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">Your budget notes</a>
          <a href="#making" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">Day 2 making</a>
          <a href="#account" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">Maker profile</a>
        </div>
        <p className="text-xs text-neutral-500">Your numbers are not a client quote. No price has been approved, and nothing on this page takes payment.</p>
      </ProposalHero>
      <ProposalSection id="budget" kicker="01 / Budget" title="Time you would dedicate">
        <p>Three lines have to be clear before we price anything for the client. Only materials have a number so far.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['Materials', 'High-grade plywood and good screws. Buy the 8 ft panel, about $70, and drive there and back. The full panel is the better deal.'],
            ['Dimensions', 'Still needed from the client. Width, depth, height, and how the table meets the wall.'],
            ['Photograph', 'Still needed. A photo of the space or the reference, before anyone cuts.'],
          ].map(([title, detail]) => (
            <div key={title} className="rounded-2xl border border-[var(--cdc-border)] p-4">
              <h3 className="font-semibold text-neutral-900 dark:text-neutral-100">{title}</h3>
              <p className="mt-2 text-sm">{detail}</p>
            </div>
          ))}
        </div>
      </ProposalSection>
      <ProposalSection id="making" kicker="02 / Prep" title="Day 2 is the making day">
        <div className="rounded-2xl border border-[var(--cdc-border)] bg-neutral-50 p-5 dark:bg-neutral-900/40">
          <p className="font-mono text-xs uppercase tracking-widest text-neutral-500">Your time / not the client price</p>
          <p className="mt-3 text-3xl font-semibold text-neutral-900 dark:text-neutral-100">$250 for one day</p>
          <p className="mt-3">The deadline is still custom. It is not set. This day includes routing wires through the wall and through ports in the tabletop, with a plastic or wood grommet, closed flush.</p>
        </div>
        <p>Finish is a choice with the client, not a decision yet.</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Glue Formica to the plywood, or buy it pre-glued, the way kitchens were done in the 80s and 90s.</li>
          <li>Stain it.</li>
          <li>Paint it.</li>
          <li>Add a glass top, or make the top out of glass.</li>
          <li>Stainless steel. DCC can source that.</li>
        </ul>
        <p>The $70 panel and the $250 day do not include Formica, glass, stainless, or the drive as a separate client charge. We do not add those up and send them to her.</p>
      </ProposalSection>
      <ProposalSection id="quote" kicker="03 / For the client" title="What she should see">
        <p>A short page, later: the table, the finish she picks, and you. The quote waits until the dimensions and the photograph are in. Your day rate and the panel price stay off that page. Public fabricator profiles already leave rates off.</p>
        <p className="text-xs text-neutral-500">Quote pending. No payment, acceptance, or production reservation is enabled here.</p>
      </ProposalSection>
      <ProposalSection id="account" kicker="04 / The ask" title="A maker account, with your photo">
        <p>We would like you to have a DCC account as a maker, with your photograph, so that as the table proceeds we can show her who is making it. The photo is of you. It is separate from the photograph of the space.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/sign-up" className="inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">Create your maker account</Link>
          <Link href="/fabricators" className="inline-flex min-h-11 items-center rounded-full border border-[var(--cdc-border)] px-5 py-2.5 text-sm font-semibold">See how makers are shown</Link>
        </div>
      </ProposalSection>
      <ProposalSection id="details" kicker="05 / Record" title="What we still need from the client">
        <p>Use this only to write down what she sends. Dimensions and a photograph are the two things that unlock a real quote.</p>
        <MayraFabricationIntake />
      </ProposalSection>
    </ProposalChrome>
  )
}
