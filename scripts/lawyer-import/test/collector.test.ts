import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { createHttp, retryAfter } from '../http'
import { directory, parseDirectory, regionNames, regionUrl } from '../oak'
import { summarize, toCsv } from '../report'

const date = '2026-12-04T10:00:00.000Z'
const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8')

test('parses scoped cards, keeps spelling, and follows regional pagination', () => {
  const { cards, nextUrl, lastUrl } = parseDirectory(fixture('region.html'), regionUrl('Pejë'), date)
  assert.equal(cards.length, 3)
  assert.equal(cards[0].lawyer?.fullName, 'Elirë Çeliku')
  assert.equal(cards[0].lawyer?.firstName, 'Elirë')
  assert.equal(cards[0].lawyer?.lastName, 'Çeliku')
  assert.equal(cards[0].lawyer?.sourceCity, 'Deqan')
  assert.equal(cards[0].lawyer?.municipality, 'Deçan')
  assert.equal(parseDirectory(fixture('region.html').replace('Deqan', 'Ranillugu'), regionUrl('Pejë'), date)
    .cards[0].lawyer?.municipality, 'Ranillug')
  assert.equal(cards[0].lawyer?.officeAddress, 'Rr. Shembull & Bregu')
  assert.deepEqual(cards[0].lawyer?.professionalPhones, ['+38344123456', '+38349987654'])
  assert.deepEqual(cards[0].lawyer?.professionalEmails, ['elire@example.test'])
  assert.equal(cards[1].lawyer?.firstName, null)
  assert.deepEqual(cards[1].issues, ['unmappedCity', 'invalidPhone', 'invalidEmail'])
  assert.equal(cards[2].lawyer, null)
  assert.equal(new URL(nextUrl!).searchParams.get('page'), '/21')
  assert.equal(new URL(nextUrl!).searchParams.get('regjioni'), 'Pej')
  assert.equal(new URL(lastUrl!).searchParams.get('page'), '/42')
  assert.ok(!JSON.stringify(cards).includes('synthetic fixture value'))
  assert.equal(new Set(regionNames.map(regionUrl)).size, 7)
})

test('counts duplicates and missing fields, preserves ambiguous matches, and escapes CSV', () => {
  const first = parseDirectory(fixture('region.html'), regionUrl('Pejë'), date)
  const second = parseDirectory(fixture('overlap.html'), first.nextUrl!, date)
  assert.equal(second.nextUrl, null)
  const { lawyers, stats } = summarize([...first.cards, ...second.cards])
  assert.equal(stats.totalRecordsCollected, 5)
  assert.equal(stats.duplicateRecords, 1)
  assert.equal(stats.uniqueLawyers, 3)
  assert.equal(stats.invalidRecords, 1)
  assert.equal(stats.possibleDuplicateNameRegionGroups, 1)
  assert.equal(stats.regionCounts['Pejë'], 3)
  assert.equal(stats.missingFields.licenseNumber, 3)
  assert.equal(stats.missingFields.professionalEmails, 2)
  assert.match(toCsv(lawyers), /"'=SUM\(1,2\)"/u)
  assert.match(toCsv(lawyers), /"'\+38344123456; \+38349987654"/u)
})

test('rejects a missing or empty directory instead of emitting a successful empty file', () => {
  assert.throws(() => parseDirectory('<h1>Unavailable</h1>', directory, date), /Expected one/u)
  assert.throws(() => parseDirectory('<div id="lawyer-list-custom"></div>', directory, date), /no recognizable cards/u)
})

test('deduplicates stable identifiers across pages and reports conflicting details', () => {
  const page = parseDirectory(fixture('overlap.html'), directory, date)
  const identified = page.cards[1].lawyer!
  const { lawyers, stats } = summarize([
    { lawyer: identified, issues: [] },
    { lawyer: { ...identified, officeAddress: 'Updated address', sourceUrl: regionUrl('Pejë') }, issues: [] },
    { lawyer: { ...identified, sourceIdentifier: 'fixture-8' }, issues: [] },
  ])
  assert.equal(lawyers.length, 2)
  assert.equal(stats.duplicateRecords, 1)
  assert.equal(stats.conflictingIdentifierRecords, 1)
})

test('honors request spacing, robots rules, and Retry-After', async () => {
  let time = 0
  const waits: number[] = []
  const replies = [
    new Response('User-agent: *\nDisallow: /avokatet?bad\nCrawl-delay: 2\n'),
    new Response(null, { status: 429, headers: { 'Retry-After': '4' } }),
    new Response('page'),
  ]
  const http = createHttp({
    delayMs: 500, timeoutMs: 1000, retries: 1, log: () => {},
    now: () => time, sleep: async ms => { waits.push(ms); time += ms },
    fetchPage: async () => replies.shift()!,
  })
  await assert.rejects(http.getDirectory(directory), /not permitted/u)
  assert.equal(await http.checkRobots(), 'checked')
  await assert.rejects(http.getDirectory(`${directory}?bad`), /not permitted/u)
  assert.equal(await http.getDirectory(directory), 'page')
  assert.deepEqual(waits, [2000, 4000])
  assert.equal(retryAfter('Fri, 04 Dec 2026 10:00:05 GMT', Date.parse(date)), 5000)
})

test('stops on access challenge or delay beyond the current run', async () => {
  for (const response of [
    new Response('<title>Verify you are human</title>'),
    new Response(null, { status: 403 }),
    new Response(null, { status: 429, headers: { 'Retry-After': '300' } }),
  ]) {
    let requests = 0
    const http = createHttp({
      delayMs: 500, timeoutMs: 1000, retries: 2, log: () => {}, sleep: async () => {},
      fetchPage: async () => ++requests === 1 ? new Response(null, { status: 404 }) : response,
    })
    assert.equal(await http.checkRobots(), 'absent')
    await assert.rejects(http.getDirectory(directory), { accessRestricted: true })
    assert.equal(requests, 2)
  }
})
