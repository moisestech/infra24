import { LearnerCourseProjection } from '@/lib/edu-library/types'

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function weekLabel(week: number): string {
  return String(week).padStart(2, '0')
}

function layout(options: {
  title: string
  tenantName?: string
  body: string
  cssHref: string
  homeHref: string
  extraHead?: string
  scriptHref?: string
}): string {
  const brand = options.tenantName ? escapeHtml(options.tenantName) : 'Local course library'
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(options.title)}</title>
  <link rel="stylesheet" href="${escapeHtml(options.cssHref)}">
  ${options.extraHead || ''}
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="site-header">
    <p class="brand"><a href="${escapeHtml(options.homeHref)}">${brand}</a></p>
    <p class="preview-flag">Local synthetic preview. Not a live course site.</p>
  </header>
  <main id="main">
    ${options.body}
  </main>
  ${options.scriptHref ? `<script src="${escapeHtml(options.scriptHref)}"></script>` : ''}
</body>
</html>
`
}

export function renderRootPage(tenants: { slug: string; name: string }[]): string {
  const items = tenants
    .map(
      (tenant) =>
        `<li><a href="./${escapeHtml(tenant.slug)}/">${escapeHtml(tenant.name)}</a></li>`
    )
    .join('\n')
  return layout({
    title: 'Local course library preview',
    cssHref: './assets/edu-library.css',
    homeHref: './',
    body: `
      <h1>Local course library preview</h1>
      <p>Choose a fictional institution. This preview has no accounts, tracking, or live classroom tools.</p>
      <ul class="card-list">${items}</ul>
    `,
  })
}

export function renderCatalogPage(projection: LearnerCourseProjection): string {
  return layout({
    title: `${projection.tenantName} courses`,
    tenantName: projection.tenantName,
    cssHref: '../assets/edu-library.css',
    homeHref: './',
    body: `
      <h1>Courses</h1>
      <article class="card">
        <h2><a href="./learn/${escapeHtml(projection.courseId)}/">${escapeHtml(projection.courseTitle)}</a></h2>
        <p>${escapeHtml(projection.courseSummary)}</p>
      </article>
    `,
  })
}

export function renderCoursePage(projection: LearnerCourseProjection): string {
  const weeks = projection.weeks
    .map((week) => {
      const label = `Week ${weekLabel(week.week)}`
      if (!week.available) {
        return `<li class="unavailable"><span>${label}</span> <span>Unavailable</span></li>`
      }
      return `<li><a href="./weeks/${weekLabel(week.week)}/">${label}: ${escapeHtml(week.title || '')}</a> <span>${week.durationMinutes} min</span></li>`
    })
    .join('\n')

  return layout({
    title: projection.courseTitle,
    tenantName: projection.tenantName,
    cssHref: '../../../assets/edu-library.css',
    homeHref: '../../',
    body: `
      <p><a href="../../">Back to courses</a></p>
      <h1>${escapeHtml(projection.courseTitle)}</h1>
      <p>${escapeHtml(projection.courseSummary)}</p>
      <h2>Weeks</h2>
      <ul class="week-list">${weeks}</ul>
      <p class="meta">Rights: ${escapeHtml(projection.rights.holder)}. ${escapeHtml(projection.rights.license)}.</p>
    `,
  })
}

export function renderWeekPage(projection: LearnerCourseProjection): string {
  const week = projection.publishedWeek
  if (!week) {
    return renderUnavailableWeekPage(projection, 1)
  }
  const objectives = week.objectives.map((item) => `<li>${escapeHtml(item)}</li>`).join('\n')
  const segments = week.segments
    .map(
      (segment) => `
        <li>
          <h3>${escapeHtml(segment.title)}</h3>
          <p>${segment.minutes} minutes</p>
          <p>${escapeHtml(segment.learnerSummary)}</p>
        </li>`
    )
    .join('\n')

  return layout({
    title: `${projection.courseTitle} week ${weekLabel(week.week)}`,
    tenantName: projection.tenantName,
    cssHref: '../../../../../assets/edu-library.css',
    homeHref: '../../../../',
    body: `
      <p><a href="../../">Back to course</a></p>
      <h1>Week ${weekLabel(week.week)}: ${escapeHtml(week.title)}</h1>
      <p>${week.durationMinutes} minutes</p>
      <h2>Objectives</h2>
      <ul>${objectives}</ul>
      <h2>Lesson sequence</h2>
      <ol class="segment-list">${segments}</ol>
      <p><a href="./resources/">Week ${weekLabel(week.week)} resources</a></p>
    `,
  })
}

export function renderUnavailableWeekPage(projection: LearnerCourseProjection, week: number): string {
  return layout({
    title: `${projection.courseTitle} week ${weekLabel(week)} unavailable`,
    tenantName: projection.tenantName,
    cssHref: '../../../../../assets/edu-library.css',
    homeHref: '../../../../',
    body: `
      <p><a href="../../">Back to course</a></p>
      <h1>Week ${weekLabel(week)}</h1>
      <p>This week is unavailable.</p>
    `,
  })
}

export function renderResourcesPage(projection: LearnerCourseProjection): string {
  const week = projection.publishedWeek
  const weekNumber = week ? weekLabel(week.week) : '01'
  const items = projection.resources
    .map((resource) => {
      if (resource.availability === 'placeholder' || !resource.href) {
        return `<li>
          <h2>${escapeHtml(resource.title)}</h2>
          <p>Audience: learner</p>
          <p>This file is not available in the local preview.</p>
        </li>`
      }
      const href = resource.href.startsWith('print/')
        ? `../print/`
        : `../../../../${projection.tenantSlug}/${resource.href}`
      return `<li>
        <h2><a href="${escapeHtml(href)}">${escapeHtml(resource.title)}</a></h2>
        <p>Audience: learner</p>
        <p>${escapeHtml(resource.accessibleName)}</p>
      </li>`
    })
    .join('\n')

  return layout({
    title: `${projection.courseTitle} week ${weekNumber} resources`,
    tenantName: projection.tenantName,
    cssHref: '../../../../../../assets/edu-library.css',
    homeHref: '../../../../../',
    body: `
      <p><a href="../">Back to lesson</a></p>
      <h1>Week ${weekNumber} resources</h1>
      <ul class="card-list">${items}</ul>
    `,
  })
}

export function renderPrintPage(projection: LearnerCourseProjection): string {
  const week = projection.publishedWeek
  if (!week) return renderNotFoundPage()
  const objectives = week.objectives.map((item) => `<li>${escapeHtml(item)}</li>`).join('\n')
  const segments = week.segments
    .map(
      (segment) =>
        `<li><strong>${escapeHtml(segment.title)}</strong> (${segment.minutes} min): ${escapeHtml(segment.learnerSummary)}</li>`
    )
    .join('\n')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(projection.courseTitle)} week ${weekLabel(week.week)} printable outline</title>
  <link rel="stylesheet" href="../../../../../../assets/edu-library.css">
</head>
<body class="print-page">
  <main id="main">
    <h1>${escapeHtml(projection.courseTitle)}</h1>
    <p>${escapeHtml(projection.tenantName)} · Week ${weekLabel(week.week)} · ${week.durationMinutes} minutes</p>
    <h2>Objectives</h2>
    <ul>${objectives}</ul>
    <h2>Sequence</h2>
    <ol>${segments}</ol>
    <p class="meta">${escapeHtml(projection.accessible.textAlternative)}</p>
  </main>
</body>
</html>
`
}

export function renderPresenterPage(projection: LearnerCourseProjection): string {
  const week = projection.publishedWeek
  if (!week) return renderNotFoundPage()
  const slides = [
    {
      title: projection.courseTitle,
      body: `Week ${weekLabel(week.week)} · ${week.durationMinutes} minutes`,
      minutes: 0,
    },
    ...week.segments.map((segment) => ({
      title: segment.title,
      body: segment.learnerSummary,
      minutes: segment.minutes,
    })),
  ]
  const payload = escapeHtml(JSON.stringify(slides))
  return layout({
    title: `${projection.courseTitle} presenter`,
    tenantName: projection.tenantName,
    cssHref: '../../../assets/edu-library.css',
    homeHref: '../../',
    extraHead: `<meta name="edu-presenter" content="local-only">`,
    scriptHref: '../../../assets/presenter.js',
    body: `
      <h1>Presenter</h1>
      <p>Local instructor view. Keyboard: Left/Right or Space to move, P to pause, R to restart the segment clock, 0 to reset.</p>
      <section class="presenter" aria-live="polite">
        <p id="slide-kicker"></p>
        <h2 id="slide-title"></h2>
        <p id="slide-body"></p>
        <p id="slide-clock"></p>
      </section>
      <p>
        <button type="button" id="prev-slide">Previous</button>
        <button type="button" id="next-slide">Next</button>
        <button type="button" id="pause-slide">Pause</button>
        <button type="button" id="restart-slide">Restart clock</button>
        <button type="button" id="reset-slide">Reset</button>
      </p>
      <pre id="slide-data" hidden>${payload}</pre>
    `,
  })
}

export function renderNotFoundPage(): string {
  return layout({
    title: 'Page not found',
    cssHref: '/assets/edu-library.css',
    homeHref: '/',
    body: `
      <h1>Page not found</h1>
      <p>This local preview does not include that tenant, course, or file.</p>
    `,
  })
}

export const EDU_LIBRARY_CSS = `
:root {
  color-scheme: light;
  --bg: #f7f4ee;
  --ink: #1b1b1b;
  --muted: #3f3f3f;
  --line: #1b1b1b;
  --card: #fffdf8;
  --focus: #0b57d0;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: Georgia, "Times New Roman", serif;
  background: var(--bg);
  color: var(--ink);
  line-height: 1.5;
  font-size: 1.05rem;
}
.skip {
  position: absolute;
  left: -999px;
  top: 0;
}
.skip:focus {
  left: 0.75rem;
  top: 0.75rem;
  background: #fff;
  padding: 0.5rem 0.75rem;
  outline: 3px solid var(--focus);
}
.site-header, main { padding: 1rem; max-width: 48rem; }
.brand { font-size: 1.1rem; font-weight: 700; margin: 0; }
.preview-flag, .meta, .unavailable { color: var(--muted); }
a { color: #0a3d91; }
a:focus, button:focus { outline: 3px solid var(--focus); outline-offset: 2px; }
.card, .card-list li, .week-list li, .segment-list li {
  background: var(--card);
  border: 1px solid var(--line);
  padding: 0.85rem 1rem;
  margin: 0.75rem 0;
  list-style: none;
}
.card-list, .week-list, .segment-list { padding: 0; }
button {
  font: inherit;
  margin: 0.25rem 0.35rem 0.25rem 0;
  padding: 0.45rem 0.7rem;
  background: #fff;
  border: 1px solid var(--line);
}
.presenter { min-height: 12rem; }
@media (max-width: 390px) {
  body { font-size: 1rem; }
  .site-header, main { padding: 0.85rem; }
}
@media print {
  .site-header, .skip, button { display: none; }
  body { background: #fff; }
}
`

export const EDU_LIBRARY_PRESENTER_JS = `
(function () {
  var dataNode = document.getElementById('slide-data');
  if (!dataNode) return;
  var slides = [];
  try { slides = JSON.parse(dataNode.textContent || '[]'); } catch (e) { slides = []; }
  var index = 0;
  var paused = false;
  var remaining = 0;
  var timer = null;
  var title = document.getElementById('slide-title');
  var body = document.getElementById('slide-body');
  var kicker = document.getElementById('slide-kicker');
  var clock = document.getElementById('slide-clock');

  function current() { return slides[index] || { title: 'No slides', body: '', minutes: 0 }; }

  function render() {
    var slide = current();
    kicker.textContent = 'Slide ' + (index + 1) + ' of ' + slides.length;
    title.textContent = slide.title || '';
    body.textContent = slide.body || '';
    clock.textContent = slide.minutes ? ('Segment clock: ' + remaining + 's' + (paused ? ' (paused)' : '')) : 'No segment clock';
  }

  function stopTimer() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function startTimer() {
    stopTimer();
    var slide = current();
    remaining = (slide.minutes || 0) * 60;
    if (!slide.minutes) { render(); return; }
    timer = setInterval(function () {
      if (paused) return;
      remaining = Math.max(0, remaining - 1);
      render();
    }, 1000);
    render();
  }

  function go(nextIndex) {
    index = Math.max(0, Math.min(slides.length - 1, nextIndex));
    paused = false;
    startTimer();
  }

  document.getElementById('prev-slide').addEventListener('click', function () { go(index - 1); });
  document.getElementById('next-slide').addEventListener('click', function () { go(index + 1); });
  document.getElementById('pause-slide').addEventListener('click', function () { paused = !paused; render(); });
  document.getElementById('restart-slide').addEventListener('click', function () { paused = false; startTimer(); });
  document.getElementById('reset-slide').addEventListener('click', function () { go(0); });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowRight' || event.key === ' ') { event.preventDefault(); go(index + 1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1); }
    else if (event.key === 'p' || event.key === 'P') { paused = !paused; render(); }
    else if (event.key === 'r' || event.key === 'R') { paused = false; startTimer(); }
    else if (event.key === '0') { go(0); }
  });

  go(0);
})();
`
