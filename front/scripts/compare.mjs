import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { parseQuery, stringifyQuery } from 'vue-router'

const base = new URL(process.env.COMPARE_BASE_URL || 'http://localhost:5173/')
const queries = [
  '?a=nazir&b=megillah&lang=he',
  '?a=nazir&b=megillah',
  '?texts=',
  '?texts',
  '?a=nazir&b=nazir',
  '?a=unknown&b=megillah',
  '?a=nazir&b=nazir&b=megillah',
  '?a=nazir&a=megillah&b=megillah',
  '?a',
  '?texts=tosafot,main,unknown,main',
  '?texts=unknown',
  '?texts=main&texts=rashi',
].map(parseQuery)

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  await page.route(base.href, (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Comparison regression</title>',
  }))
  await page.goto(base.href)
  const report = await page.evaluate(async (queries) => {
    const { buildComparison, compareTarget, readCompareQuery } = await import('/src/utils/compare.ts')
    const response = await fetch('/shas-front.json')
    if (!response.ok) throw new Error(`Could not load comparison fixtures: HTTP ${response.status}`)
    const { tractates } = await response.json()
    const fixture = (id) => {
      const tractate = tractates.find((item) => item.id === id)
      if (!tractate) throw new Error(`Missing comparison fixture: ${id}`)
      return tractate
    }
    const validIds = new Set(tractates.map(({ id }) => id))
    const parsed = queries.map((query, i) =>
      readCompareQuery(query, validIds, i === 1 ? ['ran'] : ['rashi', 'unknown', 'main', 'rashi']),
    )
    const targets = [
      compareTarget(),
      compareTarget(null, 'megillah', []),
      compareTarget('nazir', null, ['tosafot', 'rashi', 'main', 'rashi']),
    ]

    const { naz, meg, ned, shek, kin, pes, bb, bei, taa } = {
      naz: fixture('nazir'), meg: fixture('megillah'), ned: fixture('nedarim'),
      shek: fixture('shekalim'), kin: fixture('kinim'), pes: fixture('pesachim'),
      bb: fixture('bava-basra'), bei: fixture('beitzah'), taa: fixture('taanis'),
    }
    const sample = (id, total, printedSides = 2, extraTexts = []) => ({
      id, printedSides, order: 'Moed', firstAmud: '2a', lastAmud: '2b',
      otherCommentaries: 'none', columns: [], pages: [],
      texts: [{ id: 'main', state: 'measured', total }, ...extraTexts],
    })

    return {
      parsed, targets,
      gemara: buildComparison(naz, meg, ['main']),
      tie: buildComparison(bei, taa, ['main']).difference,
      printedSubset: buildComparison(naz, ned, ['ran', 'main', 'main']),
      absent: buildComparison(naz, meg, ['ran']),
      empty: buildComparison(naz, meg, []),
      partial: buildComparison(ned, naz, ['tosafot', 'main']),
      commentaryCoverage: buildComparison(shek, kin, ['rashbam', 'main', 'rashi']),
      rashbam: buildComparison(pes, bb, ['rashbam']),
      zero: buildComparison(sample('zero', 0), sample('positive', 1), ['main']),
      roundTie: buildComparison(sample('a', 2.04), sample('b', 2.049), ['main']).difference,
      boundary: buildComparison(sample('a', 1000.05), sample('b', 1000.04), ['main']),
      extent: buildComparison(
        sample('partial', 150, 6, [{ id: 'rashi', state: 'not-measured', total: null }]),
        sample('complete', 12, 4),
        ['main', 'rashi'],
      ).extent,
    }
  }, queries)

  const { parsed, targets } = report
  assert.deepEqual(targets, [
    { name: 'compare', query: {} },
    { name: 'compare', query: { b: 'megillah', texts: '' } },
    { name: 'compare', query: { a: 'nazir', texts: 'main,rashi,tosafot' } },
  ])
  assert.equal(stringifyQuery(targets[1].query), 'b=megillah&texts=')
  const defaults = ['main', 'rashi']
  assert.deepEqual(parsed, [
    { a: 'nazir', b: 'megillah', texts: defaults, invalid: false },
    { a: 'nazir', b: 'megillah', texts: ['ran'], invalid: false },
    { a: null, b: null, texts: [], invalid: false },
    { a: null, b: null, texts: [], invalid: false },
    { a: 'nazir', b: null, texts: defaults, invalid: true },
    { a: null, b: 'megillah', texts: defaults, invalid: true },
    { a: 'nazir', b: null, texts: defaults, invalid: true },
    { a: null, b: 'megillah', texts: defaults, invalid: true },
    { a: null, b: null, texts: defaults, invalid: true },
    { a: null, b: null, texts: ['main', 'tosafot'], invalid: true },
    { a: null, b: null, texts: [], invalid: true },
    { a: null, b: null, texts: [], invalid: true },
  ])

  assert.deepEqual(report.gemara, {
    a: { id: 'nazir', printedDafim: 65, total: 11.47, status: 'complete', texts: [
      { id: 'main', state: 'measured', total: 11.47 },
    ] },
    b: { id: 'megillah', printedDafim: 30.5, total: 12.36, status: 'complete', texts: [
      { id: 'main', state: 'measured', total: 12.36 },
    ] },
    texts: ['main'],
    extent: 65,
    difference: { kind: 'difference', longer: 'b', amount: 0.9 },
  })
  assert.deepEqual(report.tie, { kind: 'tie' })
  assert.equal(report.printedSubset.a.status, 'complete')
  assert.equal(report.printedSubset.a.total, 11.47)
  assert.deepEqual(report.printedSubset.texts, ['main', 'ran'])
  assert.deepEqual(report.printedSubset.a.texts[1], { id: 'ran', state: 'not-printed', total: null })
  assert.deepEqual(report.printedSubset.b.texts[1], { id: 'ran', state: 'measured', total: 31.53 })
  assert.equal(report.absent.a.status, 'not-printed')
  assert.equal(report.empty.a.status, 'empty')
  assert.equal(report.absent.a.total, null)
  assert.equal(report.empty.a.total, null)
  assert.deepEqual(report.absent.difference, { kind: 'unavailable' })
  assert.deepEqual(report.empty.difference, { kind: 'unavailable' })

  assert.equal(report.partial.a.status, 'partial')
  assert.equal(report.partial.a.total, null)
  assert.deepEqual(report.partial.a.texts[1], { id: 'tosafot', state: 'unmeasured', total: null })
  assert.deepEqual(report.partial.difference, { kind: 'unavailable' })
  assert.equal(report.commentaryCoverage.a.status, 'partial')
  assert.equal(report.commentaryCoverage.b.status, 'partial')
  assert.deepEqual(report.commentaryCoverage.a.texts, [
    { id: 'main', state: 'measured', total: 5.02 },
    { id: 'rashi', state: 'unmeasured', total: null },
    { id: 'rashbam', state: 'unmeasured', total: null },
  ])
  assert.equal(report.rashbam.a.total, 5.28)
  assert.equal(report.rashbam.b.total, 58.12)

  assert.equal(report.zero.a.status, 'complete')
  assert.equal(report.zero.a.total, 0)
  assert.deepEqual(report.zero.a.texts, [{ id: 'main', state: 'measured', total: 0 }])
  assert.deepEqual(report.zero.difference, { kind: 'difference', longer: 'b', amount: 1 })
  assert.deepEqual(report.roundTie, { kind: 'tie' })
  assert.deepEqual(report.boundary.difference, { kind: 'difference', longer: 'a', amount: 0.1 })
  assert.equal(report.extent, 12)

  console.log('compare OK: query targets, real fixture coverage and deltas, zero, rounding, extent')
} finally {
  await browser.close()
}
