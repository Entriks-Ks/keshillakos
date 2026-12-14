import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { CollectionError, createHttp } from './http'
import { directory, offset, parseDirectory, regionNames, regionUrl, type Card, type Region } from './oak'
import { recordKey, summarize, toCsv } from './report'

const output = join(__dirname, 'output')
const checkpointPath = join(output, 'checkpoint.json')
const log = (event: string, details: Record<string, unknown> = {}) =>
  console.error(JSON.stringify({ timestamp: new Date().toISOString(), event, ...details }))

type Page = ReturnType<typeof parseDirectory>
type Checkpoint = { version: 1; selectedRegions: Region[]; pages: Record<string, Page> }

async function writeAtomic(path: string, contents: string) {
  const temp = `${path}.${process.pid}.tmp`
  try {
    await writeFile(temp, contents, { encoding: 'utf8', mode: 0o600 })
    await rename(temp, path)
  } finally {
    await unlink(temp).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
  }
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

function numberOption(value: string, name: string, min: number, max: number) {
  if (!/^\d+$/u.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`--${name} must be an integer between ${min} and ${max}`)
  }
  return Number(value)
}

async function main() {
  const { values } = parseArgs({
    options: {
      help: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, resume: { type: 'boolean' },
      'audit-all-pages': { type: 'boolean' }, region: { type: 'string', multiple: true },
      limit: { type: 'string' }, 'delay-ms': { type: 'string', default: '1500' },
      'timeout-ms': { type: 'string', default: '20000' }, retries: { type: 'string', default: '2' },
    },
  })
  if (values.help) {
    console.log('npm run collect -- [--dry-run] [--limit N] [--region NAME ...] [--resume] [--audit-all-pages] [--delay-ms N] [--timeout-ms N] [--retries N]')
    return
  }
  const selectedRegions = regionNames.filter(region => !values.region || values.region.includes(region))
  if (values.region?.some(region => !regionNames.some(name => name === region))) {
    throw new Error(`--region must be one of ${regionNames.join(', ')}`)
  }
  const limit = values.limit === undefined ? undefined : numberOption(values.limit, 'limit', 1, 100_000)
  const sample = limit !== undefined || selectedRegions.length < regionNames.length
  if (values.resume && (values['dry-run'] || sample)) throw new Error('--resume requires a nationwide run that writes output')
  if (values['audit-all-pages'] && sample) throw new Error('--audit-all-pages requires a nationwide run')
  const persist = !values['dry-run'] && !sample
  const http = createHttp({
    delayMs: numberOption(values['delay-ms'], 'delay-ms', 500, 120_000),
    timeoutMs: numberOption(values['timeout-ms'], 'timeout-ms', 1000, 120_000),
    retries: numberOption(values.retries, 'retries', 0, 5),
    log,
  })
  let checkpoint: Checkpoint = { version: 1, selectedRegions, pages: {} }
  if (values.resume) {
    checkpoint = JSON.parse(await readFile(checkpointPath, 'utf8')) as Checkpoint
    if (checkpoint.version !== 1 || JSON.stringify(checkpoint.selectedRegions) !== JSON.stringify(selectedRegions) ||
        !checkpoint.pages || typeof checkpoint.pages !== 'object' ||
        !Object.values(checkpoint.pages).every(page => Array.isArray(page.cards))) {
      throw new Error('Checkpoint does not match the current collection configuration')
    }
  }
  const errors: Array<{ region: Region | null; url: string; message: string }> = []
  const coveredRegions = new Set<Region>()
  const regionalCards: Card[] = []
  let pageCount = 0
  let resumedPageCount = 0
  let robots: string | null = null
  let activeUrl = new URL('/robots.txt', directory).href
  let restricted = false
  const collectionDate = new Date().toISOString()
  const audit = {
    mode: values['audit-all-pages'] ? 'all-pages' : 'first-and-last',
    status: 'skipped',
    pages: 0,
    uniqueLawyersObserved: 0,
    missingFromRegionalResults: 0,
    onlyInRegionalResults: null as number | null,
    addedFromNationalDirectory: 0,
    lastPageOffset: null as number | null,
    lastPageCards: null as number | null,
    impliedTotalCards: null as number | null,
  }

  async function getPage(url: string) {
    activeUrl = url
    if (Object.hasOwn(checkpoint.pages, url)) {
      resumedPageCount++
      return checkpoint.pages[url]
    }
    const page = parseDirectory(await http.getDirectory(url), url, new Date().toISOString())
    checkpoint.pages[url] = page
    pageCount++
    log('page_read', { url, cards: page.cards.length })
    if (persist) await writeAtomic(checkpointPath, json(checkpoint))
    return page
  }

  const contentsSeen = new Set<string>()
  function validatePage(page: Page, region: Region | null) {
    if (region && page.cards.some(card => card.lawyer && card.lawyer.region !== region)) {
      throw new Error('OAK returned a card without the requested region')
    }
    const signature = JSON.stringify(page.cards.map(({ lawyer }) => lawyer ? recordKey(lawyer) : null).sort())
    if (contentsSeen.has(signature)) throw new Error('OAK returned a repeated page')
    contentsSeen.add(signature)
  }

  function captureError(error: unknown, region: Region | null) {
    const message = error instanceof Error ? error.message : 'Unexpected collection error'
    restricted ||= error instanceof CollectionError && error.accessRestricted
    errors.push({ region, url: activeUrl, message })
    log('collection_error', { region, url: activeUrl, message })
  }

  try {
    robots = await http.checkRobots()
    log('robots_checked', { result: robots })
    if (persist) {
      await mkdir(output, { recursive: true })
      if (!values.resume) await writeAtomic(checkpointPath, json(checkpoint))
    }
  } catch (error) {
    captureError(error, null)
  }

  if (robots && !errors.length) {
    for (const region of selectedRegions) {
      if (regionalCards.length >= (limit ?? Infinity) || restricted) break
      contentsSeen.clear()
      let next: string | null = regionUrl(region)
      try {
        while (next) {
          const page = await getPage(next)
          validatePage(page, region)
          const remaining = limit === undefined ? Infinity : limit - regionalCards.length
          regionalCards.push(...page.cards.slice(0, remaining))
          if (page.cards.length > remaining || regionalCards.length >= (limit ?? Infinity) && page.nextUrl) break
          next = page.nextUrl
        }
        if (!next) coveredRegions.add(region)
      } catch (error) {
        captureError(error, region)
      }
    }
  }

  if (!sample && coveredRegions.size === regionNames.length && !restricted) {
    contentsSeen.clear()
    try {
      const first = await getPage(directory)
      validatePage(first, null)
      audit.pages++
      audit.lastPageOffset = first.lastUrl ? offset(new URL(first.lastUrl)) : null
      const nationalCards = [...first.cards]
      let next = values['audit-all-pages'] ? first.nextUrl : first.lastUrl
      let lastPageCards = first.cards.length
      while (next) {
        const page = await getPage(next)
        validatePage(page, null)
        audit.pages++
        nationalCards.push(...page.cards)
        lastPageCards = page.cards.length
        next = values['audit-all-pages'] ? page.nextUrl : null
      }
      audit.lastPageCards = lastPageCards
      audit.impliedTotalCards = (audit.lastPageOffset ?? 0) + lastPageCards
      const national = summarize(nationalCards).lawyers
      const regional = new Set(summarize(regionalCards).lawyers.map(recordKey))
      const unmatched = national.filter(lawyer => !regional.has(recordKey(lawyer)))
      audit.uniqueLawyersObserved = national.length
      audit.missingFromRegionalResults = unmatched.length
      if (values['audit-all-pages']) {
        const allNational = new Set(national.map(recordKey))
        audit.onlyInRegionalResults = [...regional].filter(key => !allNational.has(key)).length
        audit.addedFromNationalDirectory = unmatched.length
        const unmatchedKeys = new Set(unmatched.map(recordKey))
        regionalCards.push(...nationalCards.filter(card => card.lawyer && unmatchedKeys.has(recordKey(card.lawyer))))
      }
      audit.status = unmatched.length || audit.onlyInRegionalResults ||
        audit.impliedTotalCards !== regionalCards.length ? 'discrepancy' : 'matched'
    } catch (error) {
      audit.status = 'failed'
      captureError(error, null)
    }
  }

  const { lawyers, stats } = summarize(regionalCards)
  const complete = !sample && coveredRegions.size === regionNames.length && errors.length === 0 &&
    (audit.status === 'matched' || audit.mode === 'all-pages' && audit.status === 'discrepancy')
  const report = {
    status: errors.length || (!sample && !complete) ? 'incomplete' : sample ? 'sample' : 'complete',
    collectionDate: lawyers.reduce((earliest, lawyer) => lawyer.collectedAt < earliest ? lawyer.collectedAt : earliest, collectionDate),
    finishedAt: new Date().toISOString(),
    source: { name: 'Kosovo Bar Association', url: directory, robots, pageCount, resumedPageCount },
    selectedRegions,
    coveredRegions: [...coveredRegions],
    ...stats,
    nationalDirectoryAudit: audit,
    collectionErrors: errors,
  }
  if (!values['dry-run'] && robots) {
    // A limited run or a recoverable failure cannot overwrite a complete export.
    const destination = complete ? output : join(output, sample ? 'sample' : 'incomplete')
    await mkdir(destination, { recursive: true })
    await writeAtomic(join(destination, 'lawyers.json'), json(lawyers))
    await writeAtomic(join(destination, 'lawyers.csv'), toCsv(lawyers))
    await writeAtomic(join(destination, 'import-report.json'), json(report))
  }
  console.log(json(report))
  if (report.status === 'incomplete') process.exitCode = 1
}

main().catch(error => {
  log('fatal', { message: error instanceof Error ? error.message : 'Unexpected error' })
  process.exitCode = 1
})
