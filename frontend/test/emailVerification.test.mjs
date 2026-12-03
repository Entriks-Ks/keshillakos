import assert from 'node:assert/strict'
import { test } from 'node:test'
import sq from '../src/i18n/locales/sq.ts'
import en from '../src/i18n/locales/en.ts'
import de from '../src/i18n/locales/de.ts'
import { LOCALES, localizedPath, matchLocalizedPath, seoLinks } from '../src/routes/routeMap.ts'
import { apiErrorTranslation } from '../src/utils/apiErrorMessages.ts'
import { VERIFICATION_ERROR_CODES, formatCountdown, verificationErrorKey } from '../src/utils/emailVerification.ts'

const locales = { sq, en, de }

function flatKeys(value, prefix = '') {
  return Object.entries(value).flatMap(([key, child]) =>
    child && typeof child === 'object' ? flatKeys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
}

test('countdown is shown as m:ss', () => {
  assert.equal(formatCountdown(60), '1:00')
  assert.equal(formatCountdown(59), '0:59')
  assert.equal(formatCountdown(9), '0:09')
  assert.equal(formatCountdown(0), '0:00')
  assert.equal(formatCountdown(-4), '0:00')
  assert.equal(formatCountdown(0.2), '0:01')
})

test('known backend codes map to translated messages; unknown codes fall back', () => {
  assert.equal(verificationErrorKey('OTP_INVALID'), 'verifyEmail.errors.OTP_INVALID')
  assert.equal(verificationErrorKey('SOMETHING_ELSE'), null)
  assert.equal(verificationErrorKey(undefined), null)
  for (const [name, locale] of Object.entries(locales)) {
    for (const code of VERIFICATION_ERROR_CODES) {
      assert.equal(typeof locale.verifyEmail.errors[code], 'string', `${name}: verifyEmail.errors.${code}`)
    }
  }
})

test('every verification string exists in all three languages', () => {
  const reference = flatKeys(sq.verifyEmail).sort()
  assert.ok(reference.length > 20)
  for (const [name, locale] of Object.entries(locales)) {
    assert.deepEqual(flatKeys(locale.verifyEmail).sort(), reference, name)
    for (const key of reference) {
      const text = key.split('.').reduce((node, part) => node[part], locale.verifyEmail)
      assert.ok(text.trim().length > 0, `${name}: ${key}`)
    }
    assert.match(locale.verifyEmail.resendIn, /\{\{time\}\}/)
    assert.match(locale.verifyEmail.changeEmailBody, /\{\{email\}\}/)
    assert.ok(locale.seo.verifyEmail.title && locale.seo.verifyEmail.description, `${name}: seo.verifyEmail`)
  }
})

test('backend verification messages are translated through apiErrors', () => {
  const messages = [
    'Verifiko adresën e email-it për të vazhduar',
    'Email-i është verifikuar tashmë',
    'Kodi duhet të ketë 6 shifra',
    'Kodi i verifikimit është i pasaktë',
    'Kodi i verifikimit nuk është më i vlefshëm. Kërko një kod të ri',
    'Shumë tentativa të pasakta. Kërko një kod të ri',
    'Prit pak para se të kërkosh një kod të ri',
    'Ke kërkuar shumë kode. Provo përsëri më vonë',
    'Email-i me kodin nuk u dërgua. Provo sërish pas pak',
    'Shumë kërkesa. Provo përsëri më vonë',
    'Verifikimi i email-it nuk është i disponueshëm për momentin. Provo sërish pas pak',
  ]
  for (const message of messages) {
    const translation = apiErrorTranslation(message)
    assert.ok(translation, message)
    const key = translation.key.replace('apiErrors.', '')
    for (const [name, locale] of Object.entries(locales)) assert.equal(typeof locale.apiErrors[key], 'string', `${name}: ${translation.key}`)
  }
})

test('verification page has a localised, non-indexed URL that matches the email link', () => {
  assert.deepEqual(LOCALES.map((locale) => localizedPath('verifyEmail', locale)), ['/verifiko-emailin', '/en/verify-email', '/de/e-mail-bestaetigen'])
  const match = matchLocalizedPath('/de/e-mail-bestaetigen')
  assert.equal(match?.key, 'verifyEmail')
  assert.equal(seoLinks(match, '', 'https://example.com').robots, 'noindex, follow')
})
