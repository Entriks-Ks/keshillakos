import mongoose, { Schema } from 'mongoose'

/**
 * One row per email address holding the single active sign-up verification code.
 *
 * Only an HMAC of the code is stored. Issuing a new code overwrites `codeHash`/`codeId`, which invalidates the
 * previous code. The send counters survive re-issues (and discarded registrations) so the per-email hourly limit
 * cannot be reset by re-registering. Rows are purged automatically via the TTL index on `purgeAt`.
 */
export type EmailVerificationCodeDoc = {
  email: string
  uid: string
  codeHash: string
  codeId: string
  expiresAt: Date
  attempts: number
  lastSentAt?: Date | null
  consumedAt?: Date | null
  sendWindowStartedAt: Date
  sendsInWindow: number
  purgeAt: Date
  createdAt: Date
  updatedAt: Date
}

export const emailVerificationCodeSchema = new Schema<EmailVerificationCodeDoc>(
  {
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    uid: { type: String, required: true, index: true },
    codeHash: { type: String, required: true },
    codeId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, required: true, default: 0, min: 0 },
    lastSentAt: { type: Date, default: null },
    consumedAt: { type: Date, default: null },
    sendWindowStartedAt: { type: Date, required: true },
    sendsInWindow: { type: Number, required: true, default: 0, min: 0 },
    purgeAt: { type: Date, required: true },
  },
  { timestamps: true },
)

emailVerificationCodeSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 })

export const EmailVerificationCode = mongoose.model<EmailVerificationCodeDoc>(
  'EmailVerificationCode',
  emailVerificationCodeSchema,
)
