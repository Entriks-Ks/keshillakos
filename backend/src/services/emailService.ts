import { Resend } from 'resend'

export type OutgoingEmail = {
  to: string
  subject: string
  html: string
  text: string
  /** Lets the provider drop accidental duplicate sends of the same message. */
  idempotencyKey?: string
}

/** A provider-agnostic sender; tests replace it so no real email is ever sent. */
export type EmailTransport = (email: OutgoingEmail) => Promise<void>

/** Thrown for any delivery problem. Its message is safe to log but is never returned to clients. */
export class EmailDeliveryError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'EmailDeliveryError'
  }
}

let resendClient: Resend | null = null
let resendClientKey = ''

// Env is read lazily so the key is picked up even if dotenv loads after this module is imported.
function resend(): Resend {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) throw new EmailDeliveryError('RESEND_API_KEY is not configured')
  if (!resendClient || resendClientKey !== apiKey) {
    resendClient = new Resend(apiKey)
    resendClientKey = apiKey
  }
  return resendClient
}

function sender(): string {
  const from = process.env.EMAIL_FROM?.trim()
  if (!from) throw new EmailDeliveryError('EMAIL_FROM is not configured')
  return from
}

const resendTransport: EmailTransport = async (email) => {
  let result: Awaited<ReturnType<Resend['emails']['send']>>
  try {
    result = await resend().emails.send(
      { from: sender(), to: [email.to], subject: email.subject, html: email.html, text: email.text },
      email.idempotencyKey ? { idempotencyKey: email.idempotencyKey } : undefined,
    )
  } catch (err) {
    if (err instanceof EmailDeliveryError) throw err
    throw new EmailDeliveryError(`Resend request failed: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (result.error) {
    throw new EmailDeliveryError(`Resend rejected the email: ${result.error.name ?? 'error'} ${result.error.message ?? ''}`.trim())
  }
}

let transport: EmailTransport = resendTransport

/** Test hook: swap the transport (pass nothing to restore Resend). */
export function setEmailTransport(next?: EmailTransport) {
  transport = next ?? resendTransport
}

export async function sendEmail(email: OutgoingEmail): Promise<void> {
  try {
    await transport(email)
  } catch (err) {
    throw err instanceof EmailDeliveryError
      ? err
      : new EmailDeliveryError(err instanceof Error ? err.message : String(err))
  }
}

/** Public web app origin used in email links; never trailing-slashed. */
export function frontendUrl(): string {
  return (process.env.FRONTEND_URL?.trim() || 'http://localhost:5173').replace(/\/+$/, '')
}
