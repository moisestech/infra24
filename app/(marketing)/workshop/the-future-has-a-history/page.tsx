import type { Metadata } from 'next'
import Link from 'next/link'
import { digitalArtCourse } from '@/lib/dcc/education/digital-art-course'
import { digitalArtStudioPlan } from '@/lib/dcc/education/digital-art-studio-plan'

export const metadata: Metadata = {
  title: 'The Future Has a History',
  description: 'A draft 19-week digital art curriculum connecting history, critical inquiry and studio practice.',
  robots: { index: false, follow: false },
}

export default function DigitalArtCoursePage() {
  return (
    <article className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:py-20">
      <Link href="/workshops" className="text-sm underline">← DCC workshops</Link>
      <header className="mt-8 max-w-3xl">
        <p className="font-mono text-sm uppercase tracking-widest">DCC Education Lab / Curriculum preview</p>
        <h1 className="cdc-font-display mt-3 text-4xl font-bold tracking-tight sm:text-6xl">The Future Has a History</h1>
        <p className="mt-5 text-lg leading-relaxed">Explore digital art through its historical roots, contemporary practices and possible futures. Each week connects an idea to a studio experiment.</p>
        <p className="mt-4 text-sm">19-week draft with 38 flexible teaching blocks. Historical sources are still under review; only weeks 1–4 have preliminary source links. No enrollment or school affiliation is implied.</p>
      </header>
      <nav aria-label="Jump to week" className="mt-8 flex flex-wrap gap-2">
        {digitalArtCourse.map((lesson) => <a key={lesson.slug} href={'#'+lesson.slug} className="rounded-md border border-neutral-400 px-3 py-2 text-sm underline">Week {lesson.week}</a>)}
      </nav>
      <section aria-label="Course modules" className="mt-12 space-y-5">
        {digitalArtCourse.map((lesson, index) => {
          const plan = digitalArtStudioPlan[index]
          return (
          <section key={lesson.slug} id={lesson.slug} className="scroll-mt-28 rounded-xl border border-neutral-300 p-5 dark:border-neutral-700 sm:p-7">
            <p className="font-mono text-xs uppercase tracking-wide">Week {lesson.week} / {lesson.status === 'outline' ? 'Outline' : 'Source-linked draft'}</p>
            <h2 className="mt-2 text-2xl font-semibold">{lesson.title}</h2>
            <p className="mt-2">{lesson.concept}</p>
            {plan && <div className="mt-5 space-y-4">
              <div><h3 className="font-semibold">Learning objective</h3><p>{plan.objective}</p></div>
              <div><h3 className="font-semibold">Essential question</h3><p>{plan.question}</p></div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-neutral-300 p-4 dark:border-neutral-700"><h3 className="font-semibold">Class A — Context and experiment</h3><p className="mt-2">{plan.classA}</p></div>
                <div className="rounded-lg border border-neutral-300 p-4 dark:border-neutral-700"><h3 className="font-semibold">Class B — Studio and critique</h3><p className="mt-2">{plan.classB}</p></div>
              </div>
              <div><h3 className="font-semibold">Assignment</h3><p>{plan.assignment}</p></div>
              <div><h3 className="font-semibold">Evidence of learning</h3><p>{plan.evidence}</p></div>
              <div><h3 className="font-semibold">Accessible alternative</h3><p>{plan.alternative}</p></div>
            </div>}
            {lesson.studio && <p className="mt-2">{lesson.studio}</p>}
            {lesson.sources.length > 0 && <><h3 className="mt-5 font-semibold">Explore the sources</h3><ul className="mt-2 space-y-2">{lesson.sources.map((source) => <li key={source.url}><a className="underline break-words" href={source.url}>{source.title}</a></li>)}</ul></>}
          </section>
          )
        })}
      </section>
      <footer className="mt-12 border-t border-neutral-300 pt-5 text-sm dark:border-neutral-700">Use school-approved tools. Paper-based alternatives are welcome. Do not upload personal information or classmates’ images. This resource does not collect assignments or grades.</footer>
    </article>
  )
}
