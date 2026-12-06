import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const reportsDir = resolve(projectRoot, 'reports')

const readIfExists = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '')

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const percent = (hit, found) => (found > 0 ? Math.round((hit / found) * 1000) / 10 : 0)

// ---------------------------------------------------------------
// 1. Copy the generated coverage and Playwright reports into reports/
// ---------------------------------------------------------------
const coverageSource = resolve(projectRoot, 'coverage')
const coverageDest = resolve(reportsDir, 'coverage')
if (existsSync(coverageSource)) {
  rmSync(coverageDest, { recursive: true, force: true })
  cpSync(coverageSource, coverageDest, { recursive: true })
}

const playwrightSource = resolve(projectRoot, 'playwright-report')
const playwrightDest = resolve(reportsDir, 'playwright')
if (existsSync(playwrightSource)) {
  rmSync(playwrightDest, { recursive: true, force: true })
  cpSync(playwrightSource, playwrightDest, { recursive: true })
}

// ---------------------------------------------------------------
// 2. Read summary numbers from the JUnit XML and lcov data
// ---------------------------------------------------------------
const junit = readIfExists(resolve(reportsDir, 'vitest-junit.xml'))
const rootMatch = /<testsuites\b([^>]*)>/.exec(junit)
const rootAttrs = rootMatch?.[1] || ''
const attr = (name) => {
  const match = new RegExp(`${name}="([^"]*)"`).exec(rootAttrs)
  return match ? match[1] : '0'
}
const vitestTests = Number(attr('tests'))
const vitestFailures = Number(attr('failures'))
const vitestSkipped = Number(attr('skipped'))
const vitestPassed = Math.max(0, vitestTests - vitestFailures - vitestSkipped)
const vitestPassRate = percent(vitestPassed, vitestTests)

const lcov = readIfExists(resolve(projectRoot, 'coverage', 'lcov.info'))
const lcovTotals = lcov.split('end_of_record').reduce(
  (totals, record) => {
    const value = (key) => {
      const match = new RegExp(`^${key}:(\\d+)$`, 'm').exec(record)
      return match ? Number(match[1]) : 0
    }
    totals.lf += value('LF')
    totals.lh += value('LH')
    totals.brf += value('BRF')
    totals.brh += value('BRH')
    totals.fnf += value('FNF')
    totals.fnh += value('FNH')
    return totals
  },
  { lf: 0, lh: 0, brf: 0, brh: 0, fnf: 0, fnh: 0 },
)

const e2eDir = resolve(projectRoot, 'e2e')
let e2eTests = 0
if (existsSync(e2eDir)) {
  for (const file of readdirSync(e2eDir)) {
    if (!file.endsWith('.spec.js') && !file.endsWith('.spec.ts')) continue
    const source = readFileSync(join(e2eDir, file), 'utf8')
    e2eTests += (source.match(/\btest\s*\(/g) || []).length
  }
}

const generatedAt = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
const hasCoverage = existsSync(resolve(coverageDest, 'index.html'))
const hasPlaywright = existsSync(resolve(playwrightDest, 'index.html'))

// ---------------------------------------------------------------
// 3. Write a plain-text summary alongside the XML
// ---------------------------------------------------------------
const suiteRows = []
const suiteRe = /<testsuite\b([^>]*)>/g
let suiteMatch
while ((suiteMatch = suiteRe.exec(junit))) {
  const suiteAttrs = suiteMatch[1]
  const suiteName = /name="([^"]*)"/.exec(suiteAttrs)?.[1] || 'unknown'
  const suiteTests = Number(/tests="(\d+)"/.exec(suiteAttrs)?.[1] || 0)
  const suiteFailures = Number(/failures="(\d+)"/.exec(suiteAttrs)?.[1] || 0)
  suiteRows.push(`${suiteFailures === 0 ? 'PASS' : 'FAIL'}  ${suiteName} (${suiteTests} tests, ${suiteFailures} failures)`)
}

const summaryText = [
  'ClinicSync - Vitest unit/integration results',
  `Generated: ${generatedAt}`,
  '',
  `Test Files  ${suiteRows.length} (${suiteRows.filter((row) => row.startsWith('PASS')).length} passed)`,
  `Tests       ${vitestTests} (${vitestPassed} passed, ${vitestFailures} failed, ${vitestSkipped} skipped)`,
  `Pass rate   ${vitestPassRate}%`,
  '',
  'Per-suite results:',
  ...suiteRows.map((row) => `  ${row}`),
  '',
].join('\n')

writeFileSync(resolve(reportsDir, 'vitest-results.txt'), summaryText, 'utf8')

// ---------------------------------------------------------------
// 4. Build the single landing page
// ---------------------------------------------------------------
const reportCards = [
  {
    href: 'vitest-report.html',
    title: 'Unit & Integration Tests',
    description: 'Styled Vitest report with every test, suite, and timing.',
    stats: [`${vitestPassed}/${vitestTests} passed`, `${vitestPassRate}% pass rate`, `${vitestFailures} failures`],
    tone: vitestFailures === 0 ? 'pass' : 'fail',
    badge: vitestFailures === 0 ? 'All green' : 'Needs attention',
    available: existsSync(resolve(reportsDir, 'vitest-report.html')),
  },
  {
    href: 'coverage/index.html',
    title: 'Code Coverage',
    description: 'Line, branch, and function coverage per source file.',
    stats: [`${percent(lcovTotals.lh, lcovTotals.lf)}% lines`, `${percent(lcovTotals.brh, lcovTotals.brf)}% branches`, `${percent(lcovTotals.fnh, lcovTotals.fnf)}% functions`],
    tone: 'info',
    badge: 'Coverage',
    available: hasCoverage,
  },
  {
    href: 'playwright/index.html',
    title: 'End-to-End Tests',
    description: 'Playwright browser smoke tests against the running app.',
    stats: [`${e2eTests} E2E tests`, 'Chromium', 'Smoke suite'],
    tone: 'info',
    badge: 'Playwright',
    available: hasPlaywright,
  },
]

const cards = reportCards
  .map(
    (card) => `
      <a class="report-card ${card.tone} ${card.available ? '' : 'unavailable'}" href="${card.href}">
        <div class="card-head">
          <span class="card-title">${escapeHtml(card.title)}</span>
          <span class="badge ${card.tone}">${escapeHtml(card.badge)}</span>
        </div>
        <p class="card-desc">${escapeHtml(card.description)}</p>
        <ul class="stats">
          ${card.stats.map((stat) => `<li>${escapeHtml(stat)}</li>`).join('')}
        </ul>
        <span class="open">${card.available ? 'Open report' : 'Not generated yet'} <span aria-hidden="true">→</span></span>
      </a>`,
  )
  .join('')

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>ClinicSync — Test Evidence</title>
<style>
  :root {
    --bg: #f3f6fb;
    --surface: #ffffff;
    --ink: #172033;
    --muted: #64708a;
    --line: #e3e8f2;
    --brand: #2563eb;
    --brand-soft: #e8efff;
    --pass: #12805c;
    --pass-soft: #e6f7f0;
    --fail: #c0263d;
    --fail-soft: #fdecef;
    --shadow: 0 18px 45px rgba(23, 32, 51, 0.08);
    --radius: 18px;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 48px 24px 64px;
    background:
      radial-gradient(circle at 8% -10%, #dce8ff 0, transparent 38%),
      radial-gradient(circle at 95% 0%, #e7f8f1 0, transparent 32%),
      var(--bg);
    color: var(--ink);
    font-family: "Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif;
    line-height: 1.5;
  }
  .page { max-width: 1060px; margin: 0 auto; }
  .hero { margin-bottom: 30px; }
  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 10px;
    padding: 5px 11px;
    border: 1px solid #cfe0ff;
    border-radius: 999px;
    background: var(--brand-soft);
    color: var(--brand);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  h1 { margin: 0; font-size: clamp(30px, 4vw, 42px); line-height: 1.08; letter-spacing: -0.03em; }
  .subtitle { margin: 10px 0 0; max-width: 720px; color: var(--muted); font-size: 15px; }
  .meta { margin-top: 12px; color: var(--muted); font-size: 13px; }
  .meta strong { color: var(--ink); }

  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
  .report-card {
    display: flex;
    flex-direction: column;
    min-height: 230px;
    padding: 22px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    color: inherit;
    text-decoration: none;
    box-shadow: var(--shadow);
    transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
  }
  .report-card:hover { transform: translateY(-3px); border-color: #b9c6e4; box-shadow: 0 24px 55px rgba(23, 32, 51, 0.12); }
  .report-card.unavailable { opacity: 0.55; pointer-events: none; }
  .card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .card-title { font-size: 18px; font-weight: 750; letter-spacing: -0.01em; }
  .card-desc { margin: 10px 0 16px; color: var(--muted); font-size: 13.5px; }
  .stats { display: flex; flex-wrap: wrap; gap: 7px; margin: 0 0 18px; padding: 0; list-style: none; }
  .stats li {
    padding: 5px 9px;
    border-radius: 999px;
    background: #f2f5fb;
    color: #3b4761;
    font-size: 12px;
    font-weight: 650;
  }
  .open { margin-top: auto; color: var(--brand); font-size: 13.5px; font-weight: 700; }
  .badge { padding: 4px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 750; white-space: nowrap; }
  .badge.pass { background: var(--pass-soft); color: var(--pass); }
  .badge.fail { background: var(--fail-soft); color: var(--fail); }
  .badge.info { background: var(--brand-soft); color: var(--brand); }

  .raw {
    margin-top: 26px;
    padding: 20px 22px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    box-shadow: var(--shadow);
  }
  .raw h2 { margin: 0 0 10px; font-size: 15px; letter-spacing: -0.01em; }
  .raw-links { display: flex; flex-wrap: wrap; gap: 8px; }
  .raw-links a {
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: #f8faff;
    color: #31405f;
    font-family: "Cascadia Code", Consolas, monospace;
    font-size: 12.5px;
    text-decoration: none;
  }
  .raw-links a:hover { border-color: #b9c6e4; background: var(--brand-soft); color: var(--brand); }

  .note { margin-top: 22px; color: var(--muted); font-size: 12.5px; }
  .note code { padding: 2px 6px; border-radius: 6px; background: #eaf0fb; color: #31405f; }
  @media (max-width: 640px) { body { padding: 28px 14px 44px; } }
  @media print { body { padding: 0; background: #fff; } .report-card, .raw { box-shadow: none; } }
</style>
</head>
<body>
  <main class="page">
    <header class="hero">
      <p class="eyebrow">ClinicSync · Test Evidence</p>
      <h1>Testing Dashboard</h1>
      <p class="subtitle">One place for the unit, integration, coverage, and end-to-end reports used during the project defense.</p>
      <p class="meta">Snapshot generated <strong>${escapeHtml(generatedAt)}</strong> · ${vitestPassed}/${vitestTests} Vitest tests passing</p>
    </header>

    <section class="grid" aria-label="Reports">
      ${cards}
    </section>

    <section class="raw" aria-label="Raw result files">
      <h2>Raw result files</h2>
      <div class="raw-links">
        <a href="vitest-junit.xml">vitest-junit.xml</a>
        <a href="vitest-results.txt">vitest-results.txt</a>
        <a href="vitest-report-preview.png">vitest-report-preview.png</a>
      </div>
    </section>

    <p class="note">Regenerate this folder with <code>npm run test:all</code>. Reports are snapshots from the last test run.</p>
  </main>
</body>
</html>
`

writeFileSync(resolve(reportsDir, 'index.html'), html, 'utf8')
console.log('Testing dashboard written to reports/index.html')
