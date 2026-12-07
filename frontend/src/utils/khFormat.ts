import type { TFunction } from 'i18next'
import { dateLocale } from '../i18n'

/** "40 €" / "€40" in the active language; whole euros without decimals. */
export function formatEuro(amount: number) {
  return new Intl.NumberFormat(dateLocale(), {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
}

/** "today, 17:30" · "tomorrow, 09:00" · "Mon, 09:00" for an upcoming slot. */
export function formatSlot(iso: string, t: TFunction, now = new Date()) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const locale = dateLocale()
  const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  const startOfDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const days = Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000)
  if (days === 0) return `${t('kh.card.today')}, ${time}`
  if (days === 1) return `${t('kh.card.tomorrow')}, ${time}`
  const day = date.toLocaleDateString(locale, days < 7 ? { weekday: 'short' } : { weekday: 'short', day: 'numeric', month: 'short' })
  return `${day}, ${time}`
}
