import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const reportsDir = resolve(projectRoot, 'reports')
const xmlPath = resolve(reportsDir, 'vitest-junit.xml')
const outPath = resolve(reportsDir, 'vitest-report.html')
const xml = readFileSync(xmlPath, 'utf8')

const decodeXml = (value = '') =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const parseAttrs = (source = '') => {
  const attrs = {}
  const re = /([\w:-]+)="([^"]*)"/g
  let match
  while ((match = re.exec(source))) attrs[match[1]] = decodeXml(match[2])
  return attrs
}

const formatSeconds = (value) => {
  const seconds = Number(value)
  if (!Number.isFinite(seconds)) return '—'
  if (seconds >= 1) return `${seconds.toFixed(2)} s`
  return `${Math.round(seconds * 1000)} ms`
}

const rootMatch = /<testsuites\b([^>]*)>/.exec(xml)
const root = parseAttrs(rootMatch?.[1])
const suites = []

const suiteRe = /<testsuite\b([^>]*)>([\s\S]*?)<\/testsuite>/g
let suiteMatch
while ((suiteMatch = suiteRe.exec(xml))) {
  const suiteAttrs = parseAttrs(suiteMatch[1])
  const tests = []
  const testRe = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g
  let testMatch
  while ((testMatch = testRe.exec(suiteMatch[2]))) {
    const testAttrs = parseAttrs(testMatch[1])
    const body = testMatch[2] || ''
    const failureTag = /<failure\b([^>]*)>([\s\S]*?)<\/failure>/.exec(body)
    const failureAttrs = parseAttrs(failureTag?.[1])
    tests.push({
      name: testAttrs.name || 'Unnamed test',
      time: testAttrs.time || '0',
      status: failureTag ? 'failed' : /<skipped\b/.test(body) ? 'skipped' : 'passed',
      message: failureTag ? decodeXml(failureAttrs.message || failureTag[2] || '') : '',
    })
  }
  suites.push({
    name: suiteAttrs.name || 'Unknown suite',
    tests: Number(suiteAttrs.tests || tests.length),
    failures: Number(suiteAttrs.failures || 0),
    skipped: Number(suiteAttrs.skipped || 0),
    time: suiteAttrs.time || '0',
    cases: tests,
  })
}

const totalTests = Number(root.tests || suites.reduce((sum, suite) => sum + suite.tests, 0))
const totalFailures = Number(root.failures || suites.reduce((sum, suite) => sum + suite.failures, 0))
const totalSkipped = Number(root.skipped || suites.reduce((sum, suite) => sum + suite.skipped, 0))
const totalPassed = totalTests - totalFailures - totalSkipped
const passRate = totalTests === 0 ? 0 : Math.round((totalPassed / totalTests) * 1000) / 10
const generatedAt = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })

const statusMeta = {
  passed: { label: 'Passed', icon: '✓', className: 'pass' },
  failed: { label: 'Failed', icon: '✕', className: 'fail' },
  skipped: { label: 'Skipped', icon: '–', className: 'skip' },
}

const suiteCards = suites
  .map((suite, suiteIndex) => {
    const suiteStatus = suite.failures > 0 ? 'failed' : suite.skipped === suite.tests ? 'skipped' : 'passed'
    const suiteMeta = statusMeta[suiteStatus]
    const rows = suite.cases
      .map((test) => {
        const meta = statusMeta[test.status]
        const name = escapeHtml(test.name).replace(/ &gt; /g, ' <span class="sep">›</span> ')
        return `
          <li class="test-row" data-status="${test.status}" data-search="${escapeHtml(`${test.name} ${suite.name}`).toLowerCase()}">
            <span class="test-icon ${meta.className}" aria-hidden="true">${meta.icon}</span>
            <span class="test-name">${name}</span>
            <span class="test-time">${formatSeconds(test.time)}</span>
            <span class="sr-only">${meta.label}</span>
            ${test.message ? `<pre class="failure-message">${escapeHtml(test.message)}</pre>` : ''}
          </li>`
      })
      .join('')

    return `
      <details class="suite" data-suite-index="${suiteIndex}" open>
        <summary class="suite-summary">
          <span class="chevron" aria-hidden="true">›</span>
          <span class="suite-path">${escapeHtml(suite.name)}</span>
          <span class="suite-count">${suite.tests} tests</span>
          <span class="suite-time">${formatSeconds(suite.time)}</span>
          <span class="badge ${suiteMeta.className}">${suiteMeta.icon} ${suiteMeta.label}</span>
        </summary>
        <ul class="test-list">${rows || '<li class="empty-row">No test cases recorded.</li>'}</ul>
      </details>`
  })
  .join('')

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>ClinicSync — Test Results</title>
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
    --skip: #8a6a12;
    --skip-soft: #fdf6dd;
    --shadow: 0 18px 45px rgba(23, 32, 51, 0.08);
    --radius: 16px;
  }

  * { box-sizing: border-box; }

  body {
    margin: 0;
    padding: 40px 24px 64px;
    background:
      radial-gradient(circle at 8% -10%, #dce8ff 0, transparent 38%),
      radial-gradient(circle at 95% 0%, #e7f8f1 0, transparent 32%),
      var(--bg);
    color: var(--ink);
    font-family: "Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif;
    line-height: 1.5;
  }

  .page { max-width: 1080px; margin: 0 auto; }

  .hero {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 18px;
    margin-bottom: 24px;
  }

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

  h1 { margin: 0; font-size: clamp(28px, 4vw, 40px); line-height: 1.1; letter-spacing: -0.03em; }
  .subtitle { margin: 8px 0 0; color: var(--muted); font-size: 15px; }
  .generated { color: var(--muted); font-size: 13px; text-align: right; }
  .generated strong { display: block; color: var(--ink); font-size: 14px; }

  .summary {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
    margin-bottom: 18px;
  }

  .card {
    padding: 16px 18px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    box-shadow: var(--shadow);
  }

  .card-label { margin: 0; color: var(--muted); font-size: 12px; font-weight: 700; letter-spacing: 0.07em; text-transform: uppercase; }
  .card-value { margin: 4px 0 0; font-size: 30px; font-weight: 750; line-height: 1; letter-spacing: -0.03em; }
  .card-value.pass { color: var(--pass); }
  .card-value.fail { color: var(--fail); }
  .card-note { margin: 6px 0 0; color: var(--muted); font-size: 12px; }

  .progress-card { margin-bottom: 22px; }
  .progress-top { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 10px; font-size: 14px; }
  .progress-top strong { font-size: 15px; }
  .bar { height: 12px; overflow: hidden; border-radius: 999px; background: #e9edf6; }
  .bar-fill { height: 100%; width: ${passRate}%; border-radius: inherit; background: linear-gradient(90deg, #22a06b, #12805c); transition: width 0.4s ease; }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-bottom: 16px;
  }

  .search {
    flex: 1 1 260px;
    min-width: 220px;
    padding: 11px 14px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 14px;
    box-shadow: 0 6px 18px rgba(23, 32, 51, 0.05);
  }
  .search:focus { outline: 3px solid #cfe0ff; border-color: var(--brand); }

  .tool-btn {
    padding: 10px 14px;
    border: 1px solid var(--line);
    border-radius: 11px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .tool-btn:hover { border-color: #b9c6e4; background: #f8faff; }
  .tool-btn[aria-pressed="true"] { border-color: var(--brand); background: var(--brand-soft); color: var(--brand); }

  .suite {
    margin-bottom: 12px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    box-shadow: 0 10px 30px rgba(23, 32, 51, 0.05);
  }

  .suite-summary {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 15px 18px;
    cursor: pointer;
    list-style: none;
    user-select: none;
  }
  .suite-summary::-webkit-details-marker { display: none; }
  .suite-summary:hover { background: #f8faff; }
  .suite[open] .chevron { transform: rotate(90deg); }
  .chevron { display: inline-block; color: var(--muted); font-size: 20px; line-height: 1; transition: transform 0.15s ease; }
  .suite-path { flex: 1 1 320px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: "Cascadia Code", Consolas, monospace; font-size: 13.5px; font-weight: 650; }
  .suite-count, .suite-time { color: var(--muted); font-size: 12.5px; white-space: nowrap; }

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
  }
  .badge.pass { background: var(--pass-soft); color: var(--pass); }
  .badge.fail { background: var(--fail-soft); color: var(--fail); }
  .badge.skip { background: var(--skip-soft); color: var(--skip); }

  .test-list { margin: 0; padding: 0 10px 10px; list-style: none; border-top: 1px solid var(--line); }
  .test-row {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
    align-items: start;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 9px;
    font-size: 13.5px;
  }
  .test-row:hover { background: #f7f9fe; }
  .test-row[data-status="failed"] { background: var(--fail-soft); }
  .test-icon { display: inline-grid; place-items: center; width: 19px; height: 19px; margin-top: 1px; border-radius: 50%; font-size: 11px; font-weight: 800; }
  .test-icon.pass { background: var(--pass-soft); color: var(--pass); }
  .test-icon.fail { background: var(--fail-soft); color: var(--fail); }
  .test-icon.skip { background: var(--skip-soft); color: var(--skip); }
  .test-name { min-width: 0; overflow-wrap: anywhere; }
  .test-name .sep { color: #9aa6bf; padding: 0 2px; }
  .test-time { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .failure-message { grid-column: 2 / -1; margin: 6px 0 0; padding: 10px 12px; overflow-x: auto; border-radius: 8px; background: #fff5f6; color: #8d1c2d; font-size: 12px; white-space: pre-wrap; }
  .empty-row { padding: 12px; color: var(--muted); font-size: 13px; }
  .hidden { display: none !important; }
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }

  .footer { margin-top: 26px; color: var(--muted); font-size: 12px; text-align: center; }

  @media (max-width: 640px) {
    body { padding: 24px 14px 44px; }
    .generated { text-align: left; }
    .suite-summary { flex-wrap: wrap; }
    .suite-path { flex-basis: 100%; }
    .test-row { grid-template-columns: 22px minmax(0, 1fr); }
    .test-time { grid-column: 2; }
  }

  @media print {
    body { padding: 0; background: #fff; }
    .toolbar { display: none; }
    .card, .suite { box-shadow: none; break-inside: avoid; }
    .suite { page-break-inside: avoid; }
    .suite-summary .chevron { display: none; }
  }
</style>
</head>
<body>
  <main class="page">
    <header class="hero">
      <div>
        <p class="eyebrow">ClinicSync · Test Report</p>
        <h1>Unit &amp; Integration Results</h1>
        <p class="subtitle">Generated from <code>vitest-junit.xml</code> — Vitest + React Testing Library</p>
      </div>
      <div class="generated">
        <strong>${escapeHtml(generatedAt)}</strong>
        ${totalTests} tests across ${suites.length} suites
      </div>
    </header>

    <section class="summary" aria-label="Test summary">
      <article class="card">
        <p class="card-label">Total tests</p>
        <p class="card-value">${totalTests}</p>
        <p class="card-note">${suites.length} test files</p>
      </article>
      <article class="card">
        <p class="card-label">Passed</p>
        <p class="card-value pass">${totalPassed}</p>
        <p class="card-note">${totalFailures === 0 ? 'No failures' : `${totalFailures} failed`}</p>
      </article>
      <article class="card">
        <p class="card-label">Failed</p>
        <p class="card-value ${totalFailures ? 'fail' : ''}">${totalFailures}</p>
        <p class="card-note">${totalFailures === 0 ? 'Everything is green' : 'Needs attention'}</p>
      </article>
      <article class="card">
        <p class="card-label">Skipped</p>
        <p class="card-value">${totalSkipped}</p>
        <p class="card-note">Not executed</p>
      </article>
      <article class="card">
        <p class="card-label">Duration</p>
        <p class="card-value">${formatSeconds(root.time || 0)}</p>
        <p class="card-note">Vitest run time</p>
      </article>
    </section>

    <section class="card progress-card" aria-label="Pass rate">
      <div class="progress-top">
        <span>Pass rate</span>
        <strong>${passRate}%</strong>
      </div>
      <div class="bar"><div class="bar-fill"></div></div>
    </section>

    <div class="toolbar">
      <input id="search" class="search" type="search" placeholder="Search a test or file…" aria-label="Search tests" />
      <button id="failures-only" class="tool-btn" type="button" aria-pressed="false">Failures only</button>
      <button id="expand-all" class="tool-btn" type="button">Expand all</button>
      <button id="collapse-all" class="tool-btn" type="button">Collapse all</button>
    </div>

    <section id="suites" aria-label="Test suites">
      ${suiteCards}
    </section>

    <p class="footer">ClinicSync · Automated test results · ${totalPassed}/${totalTests} passing</p>
  </main>

<script>
  const suites = document.querySelectorAll('.suite')
  const search = document.getElementById('search')
  const failuresOnly = document.getElementById('failures-only')
  const expandAll = document.getElementById('expand-all')
  const collapseAll = document.getElementById('collapse-all')

  function applyFilters() {
    const query = search.value.trim().toLowerCase()
    const onlyFailures = failuresOnly.getAttribute('aria-pressed') === 'true'

    suites.forEach((suite) => {
      let visibleTests = 0
      suite.querySelectorAll('.test-row').forEach((row) => {
        const matchesSearch = !query || row.dataset.search.includes(query)
        const matchesStatus = !onlyFailures || row.dataset.status === 'failed'
        const visible = matchesSearch && matchesStatus
        row.classList.toggle('hidden', !visible)
        if (visible) visibleTests += 1
      })
      suite.classList.toggle('hidden', visibleTests === 0)
    })
  }

  search.addEventListener('input', applyFilters)

  failuresOnly.addEventListener('click', () => {
    const pressed = failuresOnly.getAttribute('aria-pressed') === 'true'
    failuresOnly.setAttribute('aria-pressed', String(!pressed))
    applyFilters()
  })

  expandAll.addEventListener('click', () => suites.forEach((suite) => { suite.open = true }))
  collapseAll.addEventListener('click', () => suites.forEach((suite) => { suite.open = false }))
</script>
</body>
</html>
`

writeFileSync(outPath, html, 'utf8')
console.log(`HTML report written to ${outPath}`)
