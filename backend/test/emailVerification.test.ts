import assert from 'node:assert/strict'
import http from 'node:http'
import { after, afterEach, beforeEach, describe, mock, test } from 'node:test'
import express from 'express'
import type { Model } from 'mongoose'
import { EmailVerificationCode } from '../src/models/EmailVerificationCode'
import { User } from '../src/models/User'
import { requireAuth } from '../src/middleware/auth'
import { resetRateLimits } from '../src/middleware/rateLimit'
import { EmailDeliveryError, sendEmail, setEmailTransport, type OutgoingEmail } from '../src/services/emailService'
import {
  MAX_SENDS_PER_WINDOW,
  MAX_VERIFY_ATTEMPTS,
  OTP_TTL_MS,
  RESEND_COOLDOWN_MS,
  SEND_WINDOW_MS,
  EmailVerificationError,
  generateOtp,
  issueVerificationCode,
  verificationStatus,
  verifyEmailCode,
} from '../src/services/emailVerificationService'
import { verificationCodeEmail } from '../src/services/emailTemplates/verificationCodeEmail'
import { describeError, redactSensitive } from '../src/services/safeErrorLog'
import { toPublicUser } from '../src/services/userService'

process.env.FIREBASE_API_KEY = 'test-only-key'
process.env.EMAIL_OTP_SECRET = 'test-only-otp-secret'

/* ── In-memory stand-in for the Mongoose models ─────────────────────────────────────────────────────────────────────
 * Every operation yields to the event loop first and then runs synchronously, so concurrent requests interleave
 * between operations while each single operation stays atomic — the same guarantee MongoDB gives per document. */

type Row = Record<string, any>
const tick = () => new Promise<void>((resolve) => setImmediate(resolve))
const getPath = (row: Row, path: string) => path.split('.').reduce<any>((value, key) => value?.[key], row)
function setPath(row: Row, path: string, value: unknown) {
  const keys = path.split('.')
  let target = row
  for (const key of keys.slice(0, -1)) target = target[key] ??= {}
  target[keys[keys.length - 1]] = value
}
const comparable = (value: unknown) => (value instanceof Date ? value.getTime() : value)
function matches(row: Row, filter: Row) {
  return Object.entries(filter).every(([path, condition]) => {
    const value = getPath(row, path)
    if (condition === null) return value == null
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      return Object.entries(condition).every(([op, arg]) => {
        if (value == null) return false
        if (op === '$gt') return (comparable(value) as number) > (comparable(arg) as number)
        if (op === '$lt') return (comparable(value) as number) < (comparable(arg) as number)
        throw new Error(`unsupported operator ${op}`)
      })
    }
    return comparable(value) === comparable(condition)
  })
}
function applyUpdate(row: Row, update: Row, inserting: boolean) {
  for (const [path, value] of Object.entries(update.$set ?? {})) setPath(row, path, value)
  for (const [path, value] of Object.entries(update.$inc ?? {})) setPath(row, path, (getPath(row, path) ?? 0) + (value as number))
  if (inserting) for (const [path, value] of Object.entries(update.$setOnInsert ?? {})) if (value !== undefined) setPath(row, path, value)
}
const clone = <T>(value: T): T => (value == null ? value : structuredClone(value))
function query<T>(run: () => Promise<T>) {
  let pending: Promise<T> | undefined
  const exec = () => (pending ??= run())
  return { lean: exec, exec, then: (resolve: any, reject: any) => exec().then(resolve, reject) }
}

function fakeModel(model: Model<any>, unique: string[]) {
  const rows: Row[] = []
  let nextId = 1
  const methods = ['findOne', 'findById', 'findOneAndUpdate', 'create', 'updateOne', 'deleteOne'] as const
  const originals = Object.fromEntries(methods.map((name) => [name, (model as any)[name]]))
  const violatesUnique = (row: Row) => unique.some((key) => rows.some((other) => other !== row && other[key] === row[key]))
  const impl = {
    findOne: (filter: Row) => query(async () => { await tick(); return clone(rows.find((row) => matches(row, filter)) ?? null) }),
    findById: () => query(async () => null),
    findOneAndUpdate: (filter: Row, update: Row, options: Row = {}) => query(async () => {
      await tick()
      let row = rows.find((candidate) => matches(candidate, filter))
      if (!row) {
        if (!options.upsert) return null
        row = { _id: `id-${nextId++}` }
        for (const [path, value] of Object.entries(filter)) if (value === null || typeof value !== 'object') setPath(row, path, value)
        applyUpdate(row, update, true)
        if (violatesUnique(row)) throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 })
        rows.push(row)
        return clone(row)
      }
      const before = clone(row)
      applyUpdate(row, update, false)
      return clone(options.new ? row : before)
    }),
    create: async (doc: Row) => {
      await tick()
      const row = { _id: `id-${nextId++}`, ...clone(doc) }
      if (violatesUnique(row)) throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 })
      rows.push(row)
      return clone(row)
    },
    updateOne: async (filter: Row, update: Row) => {
      await tick()
      const row = rows.find((candidate) => matches(candidate, filter))
      if (row) applyUpdate(row, update, false)
      return { matchedCount: row ? 1 : 0, modifiedCount: row ? 1 : 0 }
    },
    deleteOne: async (filter: Row) => {
      await tick()
      const index = rows.findIndex((row) => matches(row, filter))
      if (index >= 0) rows.splice(index, 1)
      return { deletedCount: index >= 0 ? 1 : 0 }
    },
  }
  Object.assign(model, impl)
  return { rows, restore: () => Object.assign(model, originals) }
}

/* ── Captured email ─────────────────────────────────────────────────────────────────────────────────────────────── */

let outbox: OutgoingEmail[] = []
let failDelivery = false
const codeFrom = (email: OutgoingEmail) => /: (\d{6})\n/.exec(email.text)?.[1] ?? assert.fail('no code in email')
const lastCode = () => codeFrom(outbox[outbox.length - 1] ?? assert.fail('no email sent'))
const wrongCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0')

let codes: ReturnType<typeof fakeModel>
let users: ReturnType<typeof fakeModel>

beforeEach(() => {
  outbox = []
  failDelivery = false
  codes = fakeModel(EmailVerificationCode, ['email'])
  users = fakeModel(User, ['uid', 'email'])
  setEmailTransport(async (email) => {
    if (failDelivery) throw new EmailDeliveryError('provider unavailable')
    outbox.push(email)
  })
  resetRateLimits()
})

afterEach(() => {
  codes.restore()
  users.restore()
  setEmailTransport()
})

function seedPendingUser(uid = 'firebase-uid-1', email = 'ana@example.com') {
  users.rows.push({ _id: `user-${uid}`, uid, email, name: 'Ana Krasniqi', role: 'user', roles: ['user'], accountStatus: 'active', emailVerificationStatus: 'pending' })
  return { uid, email }
}


/** Runs `run` with the given env overrides (undefined deletes), restoring the previous values afterwards. */
async function withEnv(vars: Record<string, string | undefined>, run: () => unknown) {
  const saved = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]))
  const apply = (values: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
  apply(vars)
  try {
    await run()
  } finally {
    apply(saved)
  }
}

/** Captures console output for the duration of `run`. */
async function captureLogs(run: () => unknown) {
  const lines: string[] = []
  const spies = (['log', 'warn', 'error'] as const).map((level) =>
    mock.method(console, level, (...args: unknown[]) => { lines.push(args.map(String).join(' ')) }),
  )
  try {
    await run()
  } finally {
    for (const spy of spies) spy.mock.restore()
  }
  return lines
}

const FAKE_RESEND_KEY = 're_testonly_0123456789abcdef'

/* ── Service ────────────────────────────────────────────────────────────────────────────────────────────────────── */

describe('email verification service', () => {
  test('generates exactly six random digits', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 500; i++) {
      const code = generateOtp()
      assert.match(code, /^\d{6}$/)
      seen.add(code)
    }
    assert.ok(seen.size > 490, 'codes should not repeat in a small sample')
  })

  test('issuing stores only an HMAC of the code and emails the code', async () => {
    const { uid, email } = seedPendingUser()
    const now = new Date('2026-01-01T10:00:00Z')
    const issued = await issueVerificationCode({ uid, email, locale: 'en', now })
    const code = lastCode()
    assert.equal(outbox[0].to, email)
    assert.equal(issued.expiresAt.getTime(), now.getTime() + OTP_TTL_MS)
    assert.equal(issued.resendAvailableAt.getTime(), now.getTime() + RESEND_COOLDOWN_MS)
    const [row] = codes.rows
    assert.match(row.codeHash, /^[0-9a-f]{64}$/)
    assert.equal(JSON.stringify(row).includes(code), false, 'plain code must never be stored')
    assert.equal(row.attempts, 0)
  })

  test('the correct code activates the account', async () => {
    const { uid, email } = seedPendingUser()
    await issueVerificationCode({ uid, email, locale: 'sq' })
    await verifyEmailCode({ uid, email, code: lastCode() })
    assert.equal(users.rows[0].emailVerificationStatus, 'verified')
    assert.equal(users.rows[0].verification.email, true)
    assert.ok(codes.rows[0].consumedAt)
  })

  test('an incorrect code is rejected and counts an attempt', async () => {
    const { uid, email } = seedPendingUser()
    await issueVerificationCode({ uid, email, locale: 'sq' })
    await assert.rejects(verifyEmailCode({ uid, email, code: wrongCode(lastCode()) }), (err: EmailVerificationError) => {
      assert.equal(err.code, 'OTP_INVALID')
      assert.equal(err.attemptsRemaining, MAX_VERIFY_ATTEMPTS - 1)
      return true
    })
    await assert.rejects(verifyEmailCode({ uid, email, code: '12a456' }), { code: 'OTP_FORMAT' })
    assert.equal(users.rows[0].emailVerificationStatus, 'pending')
  })

  test('an expired code is rejected', async () => {
    const { uid, email } = seedPendingUser()
    const now = new Date('2026-01-01T10:00:00Z')
    await issueVerificationCode({ uid, email, locale: 'sq', now })
    const later = new Date(now.getTime() + OTP_TTL_MS + 1000)
    await assert.rejects(verifyEmailCode({ uid, email, code: lastCode(), now: later }), { code: 'OTP_EXPIRED' })
    assert.equal(users.rows[0].emailVerificationStatus, 'pending')
  })

  test('a used code cannot be reused', async () => {
    const { uid, email } = seedPendingUser()
    await issueVerificationCode({ uid, email, locale: 'sq' })
    const code = lastCode()
    await verifyEmailCode({ uid, email, code })
    await assert.rejects(verifyEmailCode({ uid, email, code }), { code: 'OTP_EXPIRED' })
  })

  test('resend respects the 60-second cooldown', async () => {
    const { uid, email } = seedPendingUser()
    const now = new Date('2026-01-01T10:00:00Z')
    await issueVerificationCode({ uid, email, locale: 'sq', now })
    await assert.rejects(issueVerificationCode({ uid, email, locale: 'sq', now: new Date(now.getTime() + 30_000) }), (err: EmailVerificationError) => {
      assert.equal(err.code, 'RESEND_COOLDOWN')
      assert.equal(err.retryAfterSeconds, 30)
      return true
    })
    assert.equal(outbox.length, 1)
    await issueVerificationCode({ uid, email, locale: 'sq', now: new Date(now.getTime() + RESEND_COOLDOWN_MS) })
    assert.equal(outbox.length, 2)
  })

  test('a new code invalidates the previous one', async () => {
    const { uid, email } = seedPendingUser()
    const now = new Date('2026-01-01T10:00:00Z')
    await issueVerificationCode({ uid, email, locale: 'sq', now, generate: () => '111111' })
    const resendAt = new Date(now.getTime() + RESEND_COOLDOWN_MS)
    await issueVerificationCode({ uid, email, locale: 'sq', now: resendAt, generate: () => '222222' })
    await assert.rejects(verifyEmailCode({ uid, email, code: '111111', now: resendAt }), { code: 'OTP_INVALID' })
    await verifyEmailCode({ uid, email, code: '222222', now: resendAt })
    assert.equal(users.rows[0].emailVerificationStatus, 'verified')
  })

  test('after five incorrect attempts even the correct code is refused', async () => {
    const { uid, email } = seedPendingUser()
    await issueVerificationCode({ uid, email, locale: 'sq' })
    const code = lastCode()
    for (let i = 1; i < MAX_VERIFY_ATTEMPTS; i++) {
      await assert.rejects(verifyEmailCode({ uid, email, code: wrongCode(code) }), { code: 'OTP_INVALID' })
    }
    await assert.rejects(verifyEmailCode({ uid, email, code: wrongCode(code) }), { code: 'OTP_TOO_MANY_ATTEMPTS' })
    await assert.rejects(verifyEmailCode({ uid, email, code }), { code: 'OTP_TOO_MANY_ATTEMPTS' })
    assert.equal(users.rows[0].emailVerificationStatus, 'pending')
    assert.equal((await verificationStatus({ uid, email })).hasActiveCode, false)
  })

  test('sends are limited per email per hour, and discarding does not reset the counter', async () => {
    const { uid, email } = seedPendingUser()
    const start = new Date('2026-01-01T10:00:00Z')
    for (let i = 0; i < MAX_SENDS_PER_WINDOW; i++) {
      await issueVerificationCode({ uid, email, locale: 'sq', now: new Date(start.getTime() + i * RESEND_COOLDOWN_MS) })
    }
    const next = new Date(start.getTime() + MAX_SENDS_PER_WINDOW * RESEND_COOLDOWN_MS)
    await assert.rejects(issueVerificationCode({ uid: 'another-firebase-uid', email, locale: 'sq', now: next }), { code: 'SEND_LIMIT' })
    await issueVerificationCode({ uid, email, locale: 'sq', now: new Date(start.getTime() + SEND_WINDOW_MS) })
    assert.equal(outbox.length, MAX_SENDS_PER_WINDOW + 1)
  })

  test('a provider failure leaves no usable code and no cooldown, and never verifies the account', async () => {
    const { uid, email } = seedPendingUser()
    failDelivery = true
    await assert.rejects(issueVerificationCode({ uid, email, locale: 'sq', generate: () => '333333' }), (err: EmailVerificationError) => {
      assert.equal(err.code, 'EMAIL_DELIVERY_FAILED')
      assert.equal(err.message.includes('provider'), false, 'provider details are not exposed')
      return true
    })
    await assert.rejects(verifyEmailCode({ uid, email, code: '333333' }), { code: 'OTP_EXPIRED' })
    assert.equal((await verificationStatus({ uid, email })).resendAvailableInSeconds, 0)
    failDelivery = false
    await issueVerificationCode({ uid, email, locale: 'sq' })
    assert.equal(outbox.length, 1)
    assert.equal(users.rows[0].emailVerificationStatus, 'pending')
  })

  test('concurrent submissions of the correct code succeed exactly once', async () => {
    const { uid, email } = seedPendingUser()
    await issueVerificationCode({ uid, email, locale: 'sq' })
    const code = lastCode()
    let verifiedWrites = 0
    const originalUpdateOne = User.updateOne
    User.updateOne = (async (...args: any[]) => { verifiedWrites++; return (originalUpdateOne as any)(...args) }) as any
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => verifyEmailCode({ uid, email, code })))
    User.updateOne = originalUpdateOne
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1)
    assert.ok(results.every((result) => result.status === 'fulfilled' || (result.reason as EmailVerificationError).code === 'OTP_EXPIRED'))
    assert.equal(verifiedWrites, 1)
  })

  test('concurrent wrong guesses cannot exceed the attempt limit', async () => {
    const { uid, email } = seedPendingUser()
    await issueVerificationCode({ uid, email, locale: 'sq' })
    const guesses = Array.from({ length: 25 }, (_, i) => wrongCode(String((Number(lastCode()) + i) % 1_000_000).padStart(6, '0')))
    const results = await Promise.allSettled(guesses.map((code) => verifyEmailCode({ uid, email, code })))
    const reasons = results.map((result) => (result as PromiseRejectedResult).reason.code)
    assert.equal(reasons.filter((code) => code === 'OTP_INVALID').length + reasons.filter((code) => code === 'OTP_TOO_MANY_ATTEMPTS').length, 25)
    assert.equal(codes.rows[0].attempts, MAX_VERIFY_ATTEMPTS)
  })
})

/* ── Email ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

describe('verification email', () => {
  test('template shows the code, expiry and ignore notice in each language', () => {
    for (const locale of ['sq', 'en', 'de'] as const) {
      const email = verificationCodeEmail({ code: '048213', locale, expiresInMinutes: 10 })
      assert.ok(email.text.includes('048213'))
      assert.ok(email.html.includes('0&#8202;4&#8202;8&#8202;2&#8202;1&#8202;3'))
      assert.ok(email.text.includes('10'))
      assert.ok(email.html.includes(`lang="${locale}"`))
      assert.match(email.subject, /K[eë]shillohu/)
      assert.equal(email.subject.includes('048213'), false, 'code stays out of the subject line')
    }
    assert.match(verificationCodeEmail({ code: '000000', locale: 'en', expiresInMinutes: 10 }).text, /ignore this email/)
  })

  test('Resend SDK sends with the configured sender and an idempotency key', async () => {
    const originalFetch = global.fetch
    const saved = { key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM }
    process.env.RESEND_API_KEY = 're_test_only'
    process.env.EMAIL_FROM = 'Keshillohu <no-reply@mail.test>'
    const requests: { url: string; headers: Headers; body: any }[] = []
    let status = 200
    global.fetch = (async (url: any, init: any) => {
      requests.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(init.body) })
      return status === 200
        ? new Response(JSON.stringify({ id: 'email_123' }), { status, headers: { 'content-type': 'application/json' } })
        : new Response(JSON.stringify({ name: 'validation_error', message: 'invalid from', statusCode: status }), { status, headers: { 'content-type': 'application/json' } })
    }) as typeof fetch
    const originalConsoleError = console.error
    console.error = () => undefined
    setEmailTransport()
    try {
      await sendEmail({ to: 'ana@example.com', subject: 'S', html: '<p>h</p>', text: 't', idempotencyKey: 'email-verification/abc' })
      assert.equal(requests[0].url, 'https://api.resend.com/emails')
      assert.equal(requests[0].headers.get('authorization'), 'Bearer re_test_only')
      assert.equal(requests[0].headers.get('idempotency-key'), 'email-verification/abc')
      assert.equal(requests[0].body.from, 'Keshillohu <no-reply@mail.test>')
      assert.deepEqual(requests[0].body.to, ['ana@example.com'])

      status = 422
      await assert.rejects(sendEmail({ to: 'ana@example.com', subject: 'S', html: 'h', text: 't' }), EmailDeliveryError)

      delete process.env.RESEND_API_KEY
      await assert.rejects(sendEmail({ to: 'ana@example.com', subject: 'S', html: 'h', text: 't' }), /RESEND_API_KEY/)
      assert.equal(requests.length, 2, 'no request without an API key')
    } finally {
      global.fetch = originalFetch
      console.error = originalConsoleError
      if (saved.key === undefined) delete process.env.RESEND_API_KEY
      else process.env.RESEND_API_KEY = saved.key
      if (saved.from === undefined) delete process.env.EMAIL_FROM
      else process.env.EMAIL_FROM = saved.from
    }
  })

  test('legacy accounts without a verification status are treated as verified', () => {
    assert.equal(toPublicUser({ uid: 'legacy', email: 'old@example.com', name: 'Old' }).emailVerified, true)
    assert.equal(toPublicUser({ uid: 'new', email: 'new@example.com', name: 'New', emailVerificationStatus: 'pending' }).emailVerified, false)
    assert.equal(toPublicUser({ uid: 'done', email: 'done@example.com', name: 'Done', emailVerificationStatus: 'verified' }).emailVerified, true)
  })
})

/* ── HTTP flow ──────────────────────────────────────────────────────────────────────────────────────────────────── */

type FirebaseAccount = { localId: string; email: string; password?: string; emailVerified?: boolean; displayName?: string }

describe('sign-up verification over HTTP', async () => {
  const { default: authRouter } = await import('../src/routes/auth.routes')
  const app = express()
  app.use(express.json())
  app.use('/api/auth', authRouter)
  app.get('/api/protected', requireAuth, (req, res) => { res.json({ uid: req.user!.uid, roles: req.user!.roles }) })
  const server = http.createServer(app)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`

  const originalFetch = global.fetch
  let accounts: FirebaseAccount[] = []
  let nextUid = 1
  const tokenFor = (account: FirebaseAccount) => `token-${account.localId}`
  const firebaseError = (message: string) => new Response(JSON.stringify({ error: { message } }), { status: 400 })
  global.fetch = (async (url: any, init: any) => {
    const target = String(url)
    if (target.startsWith('http://127.0.0.1')) return originalFetch(url, init)
    const body = JSON.parse(init.body)
    const op = /accounts:(\w+)/.exec(target)?.[1]
    const ok = (data: object) => new Response(JSON.stringify(data), { status: 200 })
    const byToken = () => accounts.find((account) => tokenFor(account) === body.idToken)
    if (op === 'signUp') {
      if (accounts.some((account) => account.email === body.email.toLowerCase())) return firebaseError('EMAIL_EXISTS')
      const account = { localId: `firebase-uid-${nextUid++}`, email: body.email.toLowerCase(), password: body.password, displayName: body.displayName }
      accounts.push(account)
      return ok({ ...account, idToken: tokenFor(account), refreshToken: 'r', expiresIn: '3600' })
    }
    if (op === 'signInWithPassword') {
      const account = accounts.find((candidate) => candidate.email === body.email.toLowerCase() && candidate.password === body.password)
      return account ? ok({ ...account, idToken: tokenFor(account), refreshToken: 'r', expiresIn: '3600' }) : firebaseError('INVALID_LOGIN_CREDENTIALS')
    }
    if (op === 'lookup') {
      const account = accounts.find((candidate) => tokenFor(candidate) === body.idToken || candidate.localId === body.idToken)
      return account ? ok({ users: [account] }) : firebaseError('INVALID_ID_TOKEN')
    }
    if (op === 'delete') {
      const account = byToken()
      if (!account) return firebaseError('INVALID_ID_TOKEN')
      accounts = accounts.filter((candidate) => candidate !== account)
      return ok({})
    }
    throw new Error(`unexpected request ${target}`)
  }) as typeof fetch

  after(async () => {
    global.fetch = originalFetch
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })
  beforeEach(() => { accounts = [] })

  async function call(method: string, path: string, options: { token?: string; body?: unknown } = {}) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
    const text = await response.text()
    return { status: response.status, headers: response.headers, text, body: text ? JSON.parse(text) : null }
  }
  const register = (email = 'ana@example.com', password = 'secret123') =>
    call('POST', '/api/auth/register', { body: { firstName: 'Ana', lastName: 'Krasniqi', email, password, locale: 'en' } })

  test('registration creates a pending account, emails a code and never returns it', async () => {
    const res = await register()
    assert.equal(res.status, 201)
    assert.equal(res.body.user.emailVerified, false)
    assert.deepEqual(res.body.emailVerification, { required: true, sent: true, resendAvailableInSeconds: 60 })
    assert.equal(outbox.length, 1)
    assert.equal(outbox[0].subject, 'Your Keshillohu verification code')
    assert.equal(res.text.includes(lastCode()), false)
    assert.equal(users.rows.length, 1)
    assert.equal(users.rows[0].emailVerificationStatus, 'pending')
  })

  test('unverified accounts are blocked from protected endpoints until the code is confirmed', async () => {
    const { body } = await register()
    const token = body.token
    const blocked = await call('GET', '/api/protected', { token })
    assert.equal(blocked.status, 403)
    assert.equal(blocked.body.code, 'EMAIL_NOT_VERIFIED')
    assert.equal((await call('PATCH', '/api/auth/me', { token, body: { bio: 'x' } })).status, 403)

    const me = await call('GET', '/api/auth/me', { token })
    assert.equal(me.status, 200)
    assert.equal(me.body.user.emailVerified, false)

    const status = await call('GET', '/api/auth/email-verification/status', { token })
    assert.equal(status.body.hasActiveCode, true)
    assert.equal(status.body.email, 'ana@example.com')
    assert.equal(status.text.includes(lastCode()), false)

    const wrong = await call('POST', '/api/auth/email-verification/verify', { token, body: { code: wrongCode(lastCode()) } })
    assert.equal(wrong.status, 400)
    assert.equal(wrong.body.code, 'OTP_INVALID')
    assert.equal(wrong.body.attemptsRemaining, 4)

    const verified = await call('POST', '/api/auth/email-verification/verify', { token, body: { code: lastCode() } })
    assert.equal(verified.status, 200)
    assert.equal(verified.body.user.emailVerified, true)

    const allowed = await call('GET', '/api/protected', { token })
    assert.equal(allowed.status, 200)
    assert.deepEqual(allowed.body.roles, ['user'])

    const again = await call('POST', '/api/auth/email-verification/verify', { token, body: { code: lastCode() } })
    assert.equal(again.status, 409)
    assert.equal(again.body.code, 'EMAIL_ALREADY_VERIFIED')
  })

  test('retrying registration resumes the pending account instead of duplicating it', async () => {
    const first = await register()
    const retry = await register()
    assert.equal(retry.status, 200)
    assert.equal(retry.body.user.uid, first.body.user.uid)
    assert.equal(retry.body.emailVerification.sent, false, 'cooldown still applies')
    assert.ok(retry.body.emailVerification.resendAvailableInSeconds > 0)
    assert.equal(users.rows.length, 1)
    assert.equal(accounts.length, 1)

    const otherPassword = await register('ana@example.com', 'not-the-password')
    assert.equal(otherPassword.status, 400)
    assert.equal(otherPassword.body.message, 'Ky email është i regjistruar tashmë')

    await call('POST', '/api/auth/email-verification/verify', { token: first.body.token, body: { code: lastCode() } })
    const afterVerified = await register()
    assert.equal(afterVerified.status, 400)
    assert.equal(afterVerified.body.message, 'Ky email është i regjistruar tashmë')
  })

  test('a delivery failure keeps the account pending and lets the user resend', async () => {
    failDelivery = true
    const res = await register()
    assert.equal(res.status, 201)
    assert.equal(res.body.emailVerification.deliveryFailed, true)
    assert.equal(res.body.user.emailVerified, false)

    const stillFailing = await call('POST', '/api/auth/email-verification/send', { token: res.body.token, body: { locale: 'de' } })
    assert.equal(stillFailing.status, 503)
    assert.equal(stillFailing.body.code, 'EMAIL_DELIVERY_FAILED')
    assert.equal(stillFailing.text.includes('provider'), false)

    failDelivery = false
    const resent = await call('POST', '/api/auth/email-verification/send', { token: res.body.token, body: { locale: 'de' } })
    assert.equal(resent.status, 200)
    assert.equal(outbox[0].subject, 'Dein Bestätigungscode für Keshillohu')

    const cooldown = await call('POST', '/api/auth/email-verification/send', { token: res.body.token })
    assert.equal(cooldown.status, 429)
    assert.equal(cooldown.body.code, 'RESEND_COOLDOWN')
    assert.ok(Number(cooldown.headers.get('retry-after')) > 0)
  })

  test('verification is rate limited per account', async () => {
    const { body } = await register()
    let last
    for (let i = 0; i < 16; i++) {
      last = await call('POST', '/api/auth/email-verification/verify', { token: body.token, body: { code: 'bad' } })
    }
    assert.equal(last!.status, 429)
    assert.equal(last!.body.code, 'RATE_LIMITED')
    assert.ok(Number(last!.headers.get('retry-after')) > 0)
  })

  test('existing verified accounts log in and use protected endpoints as before', async () => {
    accounts.push({ localId: 'legacy-firebase-uid', email: 'old@example.com', password: 'oldpass1' })
    users.rows.push({ _id: 'legacy', uid: 'legacy-firebase-uid', email: 'old@example.com', name: 'Old User', role: 'user', roles: ['user', 'provider'], accountStatus: 'active' })
    const login = await call('POST', '/api/auth/login', { body: { email: 'old@example.com', password: 'oldpass1' } })
    assert.equal(login.status, 200)
    assert.equal(login.body.user.emailVerified, true)
    const protectedRes = await call('GET', '/api/protected', { token: login.body.token })
    assert.equal(protectedRes.status, 200)
    assert.deepEqual(protectedRes.body.roles, ['user', 'provider'])
    assert.equal(outbox.length, 0)

    const badLogin = await call('POST', '/api/auth/login', { body: { email: 'old@example.com', password: 'wrong' } })
    assert.equal(badLogin.status, 401)
  })

  test('a pending user who returns later logs in and lands back in verification', async () => {
    await register()
    const login = await call('POST', '/api/auth/login', { body: { email: 'ana@example.com', password: 'secret123' } })
    assert.equal(login.status, 200)
    assert.equal(login.body.user.emailVerified, false)
    assert.equal((await call('GET', '/api/protected', { token: login.body.token })).status, 403)
  })

  test('Google sign-in with a verified address is not gated and completes a pending sign-up', async () => {
    const pending = await register()
    accounts[0].emailVerified = true
    const google = await call('POST', '/api/auth/google', { body: { idToken: pending.body.token } })
    assert.equal(google.status, 200)
    assert.equal(google.body.user.emailVerified, true)
    assert.equal((await call('GET', '/api/protected', { token: pending.body.token })).status, 200)

    accounts.push({ localId: 'google-firebase-uid', email: 'g@example.com', emailVerified: true, displayName: 'Gent Berisha' })
    const fresh = await call('POST', '/api/auth/google', { body: { idToken: 'google-firebase-uid' } })
    assert.equal(fresh.body.user.emailVerified, true)
  })

  test('Apple sign-in creates a verified account, also with a private relay address', async () => {
    accounts.push({ localId: 'apple-firebase-uid', email: 'abc123@privaterelay.appleid.com', emailVerified: true, displayName: 'Arta Krasniqi' })
    const apple = await call('POST', '/api/auth/apple', { body: { idToken: 'apple-firebase-uid' } })
    assert.equal(apple.status, 200)
    assert.equal(apple.body.user.emailVerified, true)
    assert.equal(apple.body.user.firstName, 'Arta')
    assert.equal((await call('GET', '/api/protected', { token: 'apple-firebase-uid' })).status, 200)

    const missing = await call('POST', '/api/auth/apple', { body: {} })
    assert.equal(missing.status, 400)
    assert.equal(missing.body.message, 'Token i Apple mungon')
  })

  test('Apple sign-in takes the name the browser passes on, and fills a placeholder name later', async () => {
    accounts.push({ localId: 'apple-named', email: 'xyz@privaterelay.appleid.com', emailVerified: true })
    const named = await call('POST', '/api/auth/apple', { body: { idToken: 'apple-named', firstName: 'Blerim', lastName: 'Gashi' } })
    assert.equal(named.status, 200)
    assert.equal(named.body.user.firstName, 'Blerim')
    assert.equal(named.body.user.lastName, 'Gashi')

    accounts.push({ localId: 'apple-hidden', email: 'q1w2@privaterelay.appleid.com', emailVerified: true })
    const unnamed = await call('POST', '/api/auth/apple', { body: { idToken: 'apple-hidden' } })
    assert.equal(unnamed.body.user.name, 'Përdorues', 'no random relay address as the name')
    const later = await call('POST', '/api/auth/apple', { body: { idToken: 'apple-hidden', firstName: 'Drita', lastName: 'Hoxha' } })
    assert.equal(later.body.user.firstName, 'Drita')

    const again = await call('POST', '/api/auth/apple', { body: { idToken: 'apple-named', firstName: 'Tjetër' } })
    assert.equal(again.body.user.firstName, 'Blerim', 'a real name is never overwritten')
  })

  test('changing the email discards only an unverified sign-up', async () => {
    const { body } = await register('typo@exmaple.com')
    const discarded = await call('DELETE', '/api/auth/email-verification/account', { token: body.token })
    assert.equal(discarded.status, 204)
    assert.equal(accounts.length, 0)
    assert.equal(users.rows.length, 0)
    assert.ok(codes.rows[0].consumedAt, 'the outstanding code is invalidated')

    const corrected = await register('ana@example.com')
    assert.equal(corrected.status, 201)
    await call('POST', '/api/auth/email-verification/verify', { token: corrected.body.token, body: { code: lastCode() } })
    const refused = await call('DELETE', '/api/auth/email-verification/account', { token: corrected.body.token })
    assert.equal(refused.status, 409)
    assert.equal(users.rows.length, 1)
  })
  /* ── Production configuration (regression: "Server error" on the verification screen) ───────────────────────── */

  test('production without EMAIL_OTP_SECRET still registers, sends and verifies (key derived from RESEND_API_KEY)', async () => {
    await withEnv({ NODE_ENV: 'production', EMAIL_OTP_SECRET: undefined, RESEND_API_KEY: FAKE_RESEND_KEY }, async () => {
      const res = await register()
      assert.equal(res.status, 201)
      assert.deepEqual(res.body.emailVerification, { required: true, sent: true, resendAvailableInSeconds: 60 })
      const code = lastCode()
      assert.equal(codes.rows[0].codeHash.includes(code), false)

      const wrong = await call('POST', '/api/auth/email-verification/verify', { token: res.body.token, body: { code: wrongCode(code) } })
      assert.equal(wrong.status, 400)
      assert.equal(wrong.body.code, 'OTP_INVALID')

      const verified = await call('POST', '/api/auth/email-verification/verify', { token: res.body.token, body: { code } })
      assert.equal(verified.status, 200)
      assert.equal(verified.body.user.emailVerified, true)
    })
  })

  test('production with no hashing key answers a typed 503 and changes nothing', async () => {
    let token = ''
    await withEnv({ NODE_ENV: 'production', EMAIL_OTP_SECRET: undefined, RESEND_API_KEY: FAKE_RESEND_KEY }, async () => {
      token = (await register()).body.token
    })
    await withEnv({ NODE_ENV: 'production', EMAIL_OTP_SECRET: undefined, RESEND_API_KEY: undefined }, async () => {
      const logs = await captureLogs(async () => {
        const verify = await call('POST', '/api/auth/email-verification/verify', { token, body: { code: lastCode() } })
        assert.equal(verify.status, 503)
        assert.equal(verify.body.code, 'VERIFICATION_UNAVAILABLE')
        assert.equal(codes.rows[0].attempts, 0, 'a configuration problem must not burn an attempt')

        const send = await call('POST', '/api/auth/email-verification/send', { token })
        assert.equal(send.status, 503)
        assert.equal(send.body.code, 'VERIFICATION_UNAVAILABLE')
      })
      assert.equal(outbox.length, 1, 'no further email was sent')
      assert.ok(logs.some((line) => line.includes('neither EMAIL_OTP_SECRET nor RESEND_API_KEY')))
      assert.ok(logs.some((line) => line.includes('/email-verification/verify -> 503 VERIFICATION_UNAVAILABLE')))
    })
    assert.equal(users.rows[0].emailVerificationStatus, 'pending')
  })

  test('an unexpected failure returns a reference and logs the cause without the code or email', async () => {
    const { body } = await register()
    const code = lastCode()
    const original = EmailVerificationCode.findOneAndUpdate
    EmailVerificationCode.findOneAndUpdate = (() => query(async () => {
      throw Object.assign(new Error(`not authorized on keshillakos to execute command { filter: { email: "ana@example.com" }, code: "${code}" }`), {
        name: 'MongoServerError',
        code: 13,
        codeName: 'Unauthorized',
      })
    })) as any
    let res: Awaited<ReturnType<typeof call>> | undefined
    const logs = await captureLogs(async () => {
      res = await call('POST', '/api/auth/email-verification/verify', { token: body.token, body: { code } })
    })
    EmailVerificationCode.findOneAndUpdate = original

    assert.equal(res!.status, 500)
    assert.equal(res!.body.message, 'Server error')
    assert.match(res!.body.ref, /^[0-9a-f]{8}$/)
    const line = logs.find((entry) => entry.includes(`ref ${res!.body.ref}`))
    assert.ok(line, 'the reference appears in the server log')
    assert.match(line, /POST \/api\/auth\/email-verification\/verify failed/)
    assert.match(line, /MongoServerError\[13\/Unauthorized\]: not authorized/)
    assert.match(line, /at /, 'stack frames are kept')
    for (const entry of logs) {
      assert.equal(entry.includes('ana@example.com'), false)
      assert.equal(entry.includes(code), false)
    }
    assert.equal(users.rows[0].emailVerificationStatus, 'pending')
  })

  test('Resend rejections are logged with the reason but without the recipient', async () => {
    const { body } = await register()
    setEmailTransport(async () => {
      throw new EmailDeliveryError('Resend rejected the email: validation_error The keshillohu.com domain is not verified (to ana@example.com)')
    })
    codes.rows[0].lastSentAt = new Date(Date.now() - 2 * 60_000)
    let res: Awaited<ReturnType<typeof call>> | undefined
    const logs = await captureLogs(async () => {
      res = await call('POST', '/api/auth/email-verification/send', { token: body.token })
    })
    assert.equal(res!.status, 503)
    assert.equal(res!.body.code, 'EMAIL_DELIVERY_FAILED')
    const line = logs.find((entry) => entry.includes('delivery failed'))
    assert.ok(line)
    assert.match(line, /domain is not verified/)
    assert.equal(logs.some((entry) => entry.includes('ana@example.com')), false)
  })
})

describe('production diagnostics', () => {
  test('error descriptions redact emails, codes and API keys', () => {
    assert.equal(
      redactSensitive('send to ana.k+test@example.co failed, code 482913, key re_AbC123456789xyz'),
      'send to [redacted-email] failed, code [redacted-digits], key [redacted-key]',
    )
    assert.equal(redactSensitive('port 27017 timeout 30000ms id 1234567'), 'port 27017 timeout 30000ms id 1234567')
    const described = describeError(Object.assign(new Error('E11000 dup key: { email: "x@y.com" }'), { code: 11000 }))
    assert.match(described, /^Error\[11000\]: E11000 dup key: \{ email: "\[redacted-email\]" \}/)
  })

  test('the startup config summary names what is missing without printing secrets', async () => {
    const { logEmailVerificationConfig } = await import('../src/services/emailVerificationService')
    let logs: string[] = []
    await withEnv({
      NODE_ENV: 'production',
      RENDER: 'true',
      RESEND_API_KEY: FAKE_RESEND_KEY,
      EMAIL_FROM: 'Keshillohu <info@keshillohu.com>',
      FRONTEND_URL: 'https://keshillohu.com/',
      EMAIL_OTP_SECRET: undefined,
      TRUST_PROXY: undefined,
    }, async () => {
      logs = await captureLogs(() => logEmailVerificationConfig())
    })
    const text = logs.join('\n')
    assert.match(text, /RESEND_API_KEY set/)
    assert.match(text, /EMAIL_FROM set \(domain keshillohu\.com\)/)
    assert.match(text, /FRONTEND_URL https:\/\/keshillohu\.com;/)
    assert.match(text, /code hashing key: derived-from-RESEND_API_KEY/)
    assert.match(text, /without TRUST_PROXY/)
    assert.equal(text.includes(FAKE_RESEND_KEY), false)
    assert.equal(text.includes('info@keshillohu.com'), false)

    await withEnv({ NODE_ENV: 'production', RESEND_API_KEY: undefined, EMAIL_FROM: undefined, EMAIL_OTP_SECRET: undefined, RENDER: undefined }, async () => {
      logs = await captureLogs(() => logEmailVerificationConfig())
    })
    assert.match(logs.join('\n'), /RESEND_API_KEY MISSING.*EMAIL_FROM MISSING.*code hashing key: missing/s)
  })
})
