import robotsParser from 'robots-parser'
import { directory, directoryUrl } from './oak'

const userAgent = 'KeshillohuLawyerImport/1.0'
const robotsUrl = new URL('/robots.txt', directory).href
type Log = (event: string, details?: Record<string, unknown>) => void

export class CollectionError extends Error {
  constructor(message: string, readonly accessRestricted = false) { super(message) }
}

export function retryAfter(value: string | null, now = Date.now()) {
  if (!value) return 0
  const delta = /^\d+$/u.test(value) ? Number(value) * 1000 : Date.parse(value) - now
  return Number.isFinite(delta) ? Math.max(0, delta) : Infinity
}

export function createHttp(options: {
  delayMs: number
  timeoutMs: number
  retries: number
  log: Log
  fetchPage?: typeof fetch
  sleep?: (ms: number) => Promise<unknown>
  now?: () => number
}) {
  const { log } = options
  const fetchPage = options.fetchPage ?? fetch
  const sleep = options.sleep ?? ((ms: number) => new Promise(resolve => setTimeout(resolve, ms)))
  const now = options.now ?? Date.now
  let nextRequest = 0
  let delay = options.delayMs
  let robots: ReturnType<typeof robotsParser> | undefined
  let robotsChecked = false

  async function request(url: string, isRobots = false): Promise<{ body: string; absent?: boolean }> {
    for (let attempt = 0; ; attempt++) {
      const wait = nextRequest - now()
      if (wait > 0) await sleep(wait)
      let status: number | undefined
      let pause = 0
      try {
        const response = await fetchPage(url, {
          headers: { 'user-agent': userAgent, accept: isRobots ? 'text/plain, */*;q=0.1' : 'text/html' },
          redirect: 'manual',
          signal: AbortSignal.timeout(options.timeoutMs),
        })
        status = response.status
        if (isRobots && [404, 410].includes(status)) {
          await response.body?.cancel()
          return { body: '', absent: true }
        }
        if (response.ok) {
          const body = await response.text()
          if (isRobots && /<(!doctype\s+html|html\b)/iu.test(body)) {
            throw new CollectionError('robots.txt returned HTML instead of crawler directives', true)
          }
          if (!isRobots && /\b(?:verify (?:that )?you are human|cf-chl-|g-recaptcha|hcaptcha)\b/iu.test(body) &&
              !body.includes('id="lawyer-list-custom"')) {
            throw new CollectionError('OAK returned a browser or CAPTCHA challenge', true)
          }
          return { body }
        }
        pause = retryAfter(response.headers.get('retry-after'), now())
        await response.body?.cancel()
        if (status !== 429 && ![408, 500, 502, 503, 504].includes(status)) {
          throw new CollectionError(`OAK returned HTTP ${status}`, isRobots || [401, 403, 407, 451].includes(status) || (status >= 300 && status < 400))
        }
      } catch (error) {
        if (error instanceof CollectionError) throw error
        // A body read can time out after the server has already sent headers.
        status = undefined
      } finally {
        nextRequest = now() + delay
      }
      const retryDelay = Math.max(delay, 1000 * 2 ** attempt, pause)
      if (pause > 60_000 || attempt >= options.retries) {
        throw new CollectionError(status ? `OAK returned HTTP ${status}` : 'OAK request failed or timed out', status === 429 || pause > 60_000 || isRobots)
      }
      log('request_retry', { url, status: status ?? null, attempt: attempt + 1, delayMs: retryDelay })
      nextRequest = now() + retryDelay
    }
  }

  return {
    async checkRobots() {
      const result = await request(robotsUrl, true)
      if (!result.absent) {
        robots = robotsParser(robotsUrl, result.body)
        const crawlDelay = robots.getCrawlDelay(userAgent)
        if (crawlDelay !== undefined && Number.isFinite(crawlDelay)) delay = Math.max(delay, crawlDelay * 1000)
      }
      robotsChecked = true
      nextRequest = Math.max(nextRequest, now() + delay)
      return result.absent ? 'absent' : 'checked'
    },
    async getDirectory(url: string) {
      if (!directoryUrl(url)) throw new CollectionError('Unexpected OAK directory URL', true)
      if (!robotsChecked || robots?.isAllowed(url, userAgent) === false) {
        throw new CollectionError('The crawler is not permitted to request this URL', true)
      }
      return (await request(url)).body
    },
  }
}
