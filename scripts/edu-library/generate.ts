import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import {
  EDU_LIBRARY_CSS,
  EDU_LIBRARY_PRESENTER_JS,
  renderCatalogPage,
  renderCoursePage,
  renderNotFoundPage,
  renderPresenterPage,
  renderPrintPage,
  renderResourcesPage,
  renderRootPage,
  renderUnavailableWeekPage,
  renderWeekPage,
} from '../../lib/edu-library/html'
import { projectLearnerCourse } from '../../lib/edu-library/project'
import { validateEduLibraryManifest } from '../../lib/edu-library/validate'
import { LearnerCourseProjection } from '../../lib/edu-library/types'

const ROOT = join(__dirname, '../..')
const FIXTURE_DIR = join(ROOT, 'previews/edu-library/fixtures')
const DEFAULT_OUT = join(ROOT, 'previews/edu-library/dist')

function writeFile(path: string, contents: string) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, contents)
}

function loadProjections(): LearnerCourseProjection[] {
  return readdirSync(FIXTURE_DIR)
    .filter((name) => name.endsWith('.json'))
    .map((name) => {
      const raw = JSON.parse(readFileSync(join(FIXTURE_DIR, name), 'utf8'))
      const manifest = validateEduLibraryManifest(raw)
      return projectLearnerCourse(manifest, manifest.tenantSlug)
    })
}

export function generateEduLibrary(outDir = DEFAULT_OUT): LearnerCourseProjection[] {
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })

  const projections = loadProjections()
  writeFile(join(outDir, 'assets/edu-library.css'), EDU_LIBRARY_CSS)
  writeFile(join(outDir, 'assets/presenter.js'), EDU_LIBRARY_PRESENTER_JS)
  writeFile(
    join(outDir, 'index.html'),
    renderRootPage(projections.map((item) => ({ slug: item.tenantSlug, name: item.tenantName })))
  )
  writeFile(join(outDir, '404.html'), renderNotFoundPage())

  for (const projection of projections) {
    const tenantRoot = join(outDir, projection.tenantSlug)
    writeFile(join(tenantRoot, 'index.html'), renderCatalogPage(projection))
    writeFile(join(tenantRoot, 'learn', projection.courseId, 'index.html'), renderCoursePage(projection))

    for (const week of projection.weeks) {
      const weekDir = join(tenantRoot, 'learn', projection.courseId, 'weeks', String(week.week).padStart(2, '0'))
      if (!week.available) {
        writeFile(join(weekDir, 'index.html'), renderUnavailableWeekPage(projection, week.week))
        continue
      }
      writeFile(join(weekDir, 'index.html'), renderWeekPage(projection))
      writeFile(join(weekDir, 'resources', 'index.html'), renderResourcesPage(projection))
      writeFile(join(weekDir, 'print', 'index.html'), renderPrintPage(projection))
    }

    writeFile(
      join(tenantRoot, 'presenter', projection.courseId, 'index.html'),
      renderPresenterPage(projection)
    )
  }

  return projections
}

if (require.main === module) {
  const outFlag = process.argv.indexOf('--out')
  const outDir = outFlag >= 0 ? process.argv[outFlag + 1] : DEFAULT_OUT
  const projections = generateEduLibrary(outDir)
  console.log(`Wrote ${projections.length} tenant libraries to ${outDir}`)
}
