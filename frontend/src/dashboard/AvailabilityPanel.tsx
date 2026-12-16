import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Alert, Button, Input, Label, TextField, toast } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react'
import {
  createAvailabilitySlot,
  createAvailabilitySlotsBulk,
  deleteAvailabilitySlot,
  fetchMyAvailability,
  type AvailabilitySlot,
} from '../api/availability'
import ConfirmActionDialog from '../components/ConfirmActionDialog'
import { getErrorMessage } from '../utils/errors'
import { RowsSkeleton } from './OverviewParts'
import './DashboardSections.css'
import './Availability.css'

const HOUR_OPTIONS = Array.from({ length: 13 }, (_, i) => {
  const hour = i + 8 // 08:00 – 20:00
  return `${String(hour).padStart(2, '0')}:00`
})

const WEEKDAYS = [
  { id: 1, key: 'mon' },
  { id: 2, key: 'tue' },
  { id: 3, key: 'wed' },
  { id: 4, key: 'thu' },
  { id: 5, key: 'fri' },
  { id: 6, key: 'sat' },
  { id: 0, key: 'sun' },
] as const

const DAY_KEY_BY_INDEX = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

const PRESETS = [
  { from: '08:00', to: '16:00' },
  { from: '09:00', to: '17:00' },
  { from: '10:00', to: '18:00' },
  { from: '09:00', to: '13:00', label: 'presetMorning' },
  { from: '13:00', to: '19:00', label: 'presetAfternoon' },
] as const

const PAGE_LIMIT = 100
const MAX_PAGES = 10

type ErrorSource = 'load' | 'weekly' | 'extra'

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function toInputDate(value: Date) {
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

function buildSlotIso(date: string, hour: string) {
  const start = new Date(`${date}T${hour}:00`)
  const end = new Date(start.getTime() + 60 * 60 * 1000)
  return { startAt: start.toISOString(), endAt: end.toISOString() }
}

function hoursInRange(from: string, to: string) {
  const start = HOUR_OPTIONS.indexOf(from)
  const end = HOUR_OPTIONS.indexOf(to)
  if (start < 0 || end < 0 || end <= start) return []
  return HOUR_OPTIONS.slice(start, end)
}

function weeklySlots(days: number[], from: string, to: string, weeks: number) {
  const hours = hoursInRange(from, to)
  const slots: Array<{ startAt: string; endAt: string }> = []
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + weeks * 7)
  for (const cursor = new Date(start); cursor < end; cursor.setDate(cursor.getDate() + 1)) {
    if (!days.includes(cursor.getDay())) continue
    const date = toInputDate(cursor)
    for (const hour of hours) {
      const range = buildSlotIso(date, hour)
      if (new Date(range.startAt).getTime() <= Date.now()) continue
      slots.push(range)
    }
  }
  return slots
}

function slotKey(startAt: string) {
  const d = new Date(startAt)
  return `${toInputDate(d)}|${pad(d.getHours())}:00`
}

function isBusy(slot: AvailabilitySlot) {
  return slot.status === 'held' || slot.status === 'booked'
}

function isFutureFree(slot: AvailabilitySlot) {
  return slot.status === 'open' && new Date(slot.startAt).getTime() > Date.now()
}

function mondayOf(offsetWeeks: number) {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  const diff = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - diff + offsetWeeks * 7)
  return d
}

function shortDate(d: Date) {
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`
}

function hourOf(time: string) {
  return Number(time.slice(0, 2))
}

async function fetchAllAvailability() {
  const first = await fetchMyAvailability({ page: 1, limit: PAGE_LIMIT })
  const all: AvailabilitySlot[] = [...first]
  const totalPages = Math.min(first.pagination?.totalPages ?? 1, MAX_PAGES)
  for (let page = 2; page <= totalPages; page++) {
    const next = await fetchMyAvailability({ page, limit: PAGE_LIMIT })
    all.push(...next)
  }
  return { slots: all, summary: first.summary ?? {} }
}

export default function AvailabilityPanel() {
  const { t } = useTranslation()
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [errorSource, setErrorSource] = useState<ErrorSource>('weekly')
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5])
  const [fromHour, setFromHour] = useState('09:00')
  const [toHour, setToHour] = useState('17:00')
  const [weeks, setWeeks] = useState(2)
  const [note, setNote] = useState('')
  const [weekOffset, setWeekOffset] = useState(0)
  const [newKeys, setNewKeys] = useState<string[]>([])
  const [selectedSlotId, setSelectedSlotId] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<AvailabilitySlot | null>(null)

  function fail(source: ErrorSource, message: string) {
    setErrorSource(source)
    setError(message)
  }

  const loadVersion = useRef(0)
  async function load() {
    const version = ++loadVersion.current
    setLoading(true)
    try {
      const result = await fetchAllAvailability()
      if (version !== loadVersion.current) return
      setSlots(result.slots)
      if (errorSource === 'load') setError('')
    } catch (err) {
      if (version === loadVersion.current) fail('load', getErrorMessage(err))
    } finally {
      if (version === loadVersion.current) setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const dayName = (d: Date) => t(`availability.weekdays.${DAY_KEY_BY_INDEX[d.getDay()]}`)
  const dayShort = (d: Date) => t(`availability.weekdaysShort.${DAY_KEY_BY_INDEX[d.getDay()]}`)
  const slotLabel = (startAt: string) => {
    const d = new Date(startAt)
    return `${dayName(d)} ${shortDate(d)} · ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  const previewCount = useMemo(
    () => weeklySlots(days, fromHour, toHour, weeks).length,
    [days, fromHour, toHour, weeks],
  )

  const byKey = useMemo(() => {
    const map = new Map<string, AvailabilitySlot>()
    for (const slot of slots) {
      if (slot.status === 'cancelled') continue
      map.set(slotKey(slot.startAt), slot)
    }
    return map
  }, [slots])

  const stats = useMemo(() => {
    let free = 0
    let busy = 0
    const freeDays = new Set<string>()
    let next: AvailabilitySlot | null = null
    for (const slot of slots) {
      if (slot.status === 'cancelled') continue
      if (isBusy(slot)) busy++
      else if (isFutureFree(slot)) {
        free++
        freeDays.add(toInputDate(new Date(slot.startAt)))
        if (!next || slot.startAt < next.startAt) next = slot
      }
    }
    return { free, busy, days: freeDays.size, next }
  }, [slots])

  const weekStart = useMemo(() => mondayOf(weekOffset), [weekOffset])
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(weekStart)
        d.setDate(d.getDate() + i)
        return d
      }),
    [weekStart],
  )

  const gridHours = useMemo(() => {
    let min = 8
    let max = 19
    const first = weekDays[0].getTime()
    const last = first + 7 * 86_400_000
    for (const slot of slots) {
      const s = new Date(slot.startAt)
      if (s.getTime() < first || s.getTime() >= last) continue
      min = Math.min(min, s.getHours())
      max = Math.max(max, s.getHours())
    }
    return Array.from({ length: max - min + 1 }, (_, i) => `${pad(min + i)}:00`)
  }, [slots, weekDays])

  const weekCounts = useMemo(() => {
    let free = 0
    let busy = 0
    for (const d of weekDays) {
      const date = toInputDate(d)
      for (const hour of gridHours) {
        const slot = byKey.get(`${date}|${hour}`)
        if (!slot) continue
        if (isBusy(slot)) busy++
        else if (isFutureFree(slot)) free++
      }
    }
    return { free, busy }
  }, [weekDays, gridHours, byKey])

  const todayKey = toInputDate(new Date())
  const nowMs = Date.now()

  function toggleDay(id: number) {
    setDays((prev) => (prev.includes(id) ? prev.filter((day) => day !== id) : [...prev, id].sort()))
  }

  function applyPreset(from: string, to: string) {
    setFromHour(from)
    setToHour(to)
  }

  function onCellPress(date: string, hour: string) {
    const key = `${date}|${hour}`
    const slot = byKey.get(key)
    if (slot) {
      if (!isFutureFree(slot)) return
      setNewKeys([])
      setSelectedSlotId((current) => (current === slot.id ? '' : slot.id))
      return
    }
    if (new Date(`${date}T${hour}:00`).getTime() <= Date.now()) return
    setSelectedSlotId('')
    setError('')
    setNewKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort()))
  }

  async function onWeeklySubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (days.length === 0) {
      fail('weekly', t('availability.pickDay'))
      return
    }
    const generated = weeklySlots(days, fromHour, toHour, weeks)
    if (generated.length > 400) {
      fail('weekly', t('availability.rangeTooLarge'))
      return
    }
    if (!generated.length) {
      fail('weekly', t('availability.noValidHours'))
      return
    }
    setSubmitting(true)
    try {
      const result = await createAvailabilitySlotsBulk({
        slots: generated,
        note: note.trim() || undefined,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
      if (result.created.length) {
        setSlots((prev) =>
          [...prev, ...result.created].sort((a, b) => a.startAt.localeCompare(b.startAt)),
        )
      }
      if (result.created.length && result.skipped) {
        toast.success(t('availability.publishedSkipped', { count: result.created.length, skipped: result.skipped }))
      } else if (result.created.length) {
        toast.success(t('availability.published', { count: result.created.length }))
      } else {
        fail('weekly', t('availability.alreadyExist'))
      }
    } catch (err) {
      toast.danger(getErrorMessage(err))
    } finally {
      setSubmitting(false)
      await load()
    }
  }

  async function onAddSelected() {
    setError('')
    if (newKeys.length === 0) {
      fail('extra', t('availability.pickHour'))
      return
    }
    setSubmitting(true)
    const created: AvailabilitySlot[] = []
    const failures: string[] = []
    try {
      for (const key of newKeys) {
        const [date, hour] = key.split('|')
        if (byKey.has(key)) {
          failures.push(t('availability.hourTaken', { hour }))
          continue
        }
        try {
          const slot = await createAvailabilitySlot({
            ...buildSlotIso(date, hour),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            note: note.trim() || undefined,
          })
          created.push(slot)
        } catch (err) {
          failures.push(`${shortDate(new Date(`${date}T${hour}:00`))} ${hour}: ${getErrorMessage(err)}`)
        }
      }
      if (created.length > 0) {
        setSlots((prev) => [...prev, ...created].sort((a, b) => a.startAt.localeCompare(b.startAt)))
        setNewKeys([])
        toast.success(
          created.length === 1
            ? t('availability.addedOne', { time: slotLabel(created[0].startAt) })
            : t('availability.addedMany', { count: created.length }),
        )
      }
      if (failures.length > 0) fail('extra', failures.join(' · '))
    } finally {
      setSubmitting(false)
      await load()
    }
  }

  async function onDelete() {
    const id = deleteTarget?.id
    if (!id || busyId) return
    setBusyId(id)
    setError('')
    try {
      await deleteAvailabilitySlot(id)
      setSlots((prev) => prev.filter((s) => s.id !== id))
      setSelectedSlotId('')
      toast.success(t('availability.deleted'))
      setDeleteTarget(null)
      await load()
    } catch (err) {
      toast.danger(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const selectedSlot = slots.find((slot) => slot.id === selectedSlotId)
  const weeklyError = error && errorSource === 'weekly' ? error : ''
  const extraError = error && errorSource === 'extra' ? error : ''
  const loadError = error && errorSource === 'load' ? error : ''
  const tooMany = previewCount > 400
  const rangeStart = hourOf(fromHour)
  const rangeEnd = hourOf(toHour)
  const weekEnd = weekDays[6]

  return (
    <section className="uo ds av2">
      <header className="uo-head">
        <div className="uo-head-copy">
          <h1>{t('dash.availability')}</h1>
          <p>{t('availability.lead')}</p>
        </div>
      </header>

      {loadError ? (
        <Alert status="danger" className="uo-alert">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('availability.loadError')}</Alert.Title>
            <Alert.Description>{loadError}</Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="outline" onPress={() => void load()}>
            {t('page.retry')}
          </Button>
        </Alert>
      ) : null}

      <div className="av2-stats">
        <div className="av2-stat is-free">
          <span className="av2-stat-icon" aria-hidden><CalendarCheck size={18} /></span>
          <strong>{loading ? '–' : stats.free}</strong>
          <span>{t('availability.v2.statFree')}</span>
        </div>
        <div className="av2-stat is-busy">
          <span className="av2-stat-icon" aria-hidden><CalendarClock size={18} /></span>
          <strong>{loading ? '–' : stats.busy}</strong>
          <span>{t('availability.v2.statBusy')}</span>
        </div>
        <div className="av2-stat">
          <span className="av2-stat-icon" aria-hidden><CalendarDays size={18} /></span>
          <strong>{loading ? '–' : stats.days}</strong>
          <span>{t('availability.v2.statDays')}</span>
        </div>
        <div className="av2-stat is-next">
          <span className="av2-stat-icon" aria-hidden><Clock3 size={18} /></span>
          <strong className="av2-stat-next">
            {loading ? '–' : stats.next ? slotLabel(stats.next.startAt) : t('availability.v2.statNone')}
          </strong>
          <span>{t('availability.v2.statNext')}</span>
        </div>
      </div>

      <form className="av2-builder" onSubmit={onWeeklySubmit}>
        <div className="av2-builder-main">
          <div className="av2-builder-head">
            <h2>{t('availability.weeklyTitle')}</h2>
            <span className="av2-tag">{t('availability.slotLength')}</span>
          </div>

          <fieldset className="av2-step">
            <legend>
              <span className="av2-step-n">1</span>
              {t('availability.workDays')}
            </legend>
            <div className="av2-days">
              {WEEKDAYS.map((day) => {
                const selected = days.includes(day.id)
                return (
                  <button
                    key={day.id}
                    type="button"
                    className={`av2-day${selected ? ' is-on' : ''}`}
                    onClick={() => toggleDay(day.id)}
                    aria-pressed={selected}
                    aria-label={t(`availability.weekdays.${day.key}`)}
                  >
                    <span className="av2-day-check" aria-hidden>{selected ? <Check size={11} strokeWidth={3} /> : null}</span>
                    {t(`availability.weekdaysShort.${day.key}`)}
                  </button>
                )
              })}
            </div>
            <div className="av2-quick">
              <button type="button" onClick={() => setDays([1, 2, 3, 4, 5])}>{t('availability.v2.weekdaysPreset')}</button>
              <button type="button" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>{t('availability.v2.everyDay')}</button>
              <button type="button" onClick={() => setDays([])}>{t('availability.v2.clear')}</button>
            </div>
          </fieldset>

          <fieldset className="av2-step">
            <legend>
              <span className="av2-step-n">2</span>
              {t('availability.v2.stepHours')}
            </legend>
            <div className="av2-presets">
              {PRESETS.map((preset) => {
                const active = preset.from === fromHour && preset.to === toHour
                return (
                  <button
                    key={`${preset.from}-${preset.to}`}
                    type="button"
                    className={`av2-preset${active ? ' is-on' : ''}`}
                    onClick={() => applyPreset(preset.from, preset.to)}
                    aria-pressed={active}
                  >
                    {'label' in preset ? <small>{t(`availability.v2.${preset.label}`)}</small> : null}
                    {preset.from.slice(0, 2)}–{preset.to.slice(0, 2)}
                  </button>
                )
              })}
            </div>
            <div className="ds-field-row">
              <label className="ds-field">
                <span className="ds-label">{t('availability.fromHour')}</span>
                <span className="ds-select">
                  <select value={fromHour} onChange={(e) => setFromHour(e.target.value)}>
                    {HOUR_OPTIONS.slice(0, -1).map((hour) => (
                      <option key={hour} value={hour}>{hour}</option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden />
                </span>
              </label>
              <label className="ds-field">
                <span className="ds-label">{t('availability.toHour')}</span>
                <span className="ds-select">
                  <select value={toHour} onChange={(e) => setToHour(e.target.value)}>
                    {HOUR_OPTIONS.slice(1).map((hour) => (
                      <option key={hour} value={hour}>{hour}</option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden />
                </span>
              </label>
              <label className="ds-field">
                <span className="ds-label">{t('availability.weeksAhead')}</span>
                <span className="ds-select">
                  <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
                    {[1, 2, 3, 4, 6, 8].map((count) => (
                      <option key={count} value={count}>{t('availability.weeks', { count })}</option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden />
                </span>
              </label>
            </div>
          </fieldset>

          <fieldset className="av2-step">
            <legend>
              <span className="av2-step-n">3</span>
              {t('availability.v2.stepExtra')}
            </legend>
            <TextField fullWidth value={note} onChange={setNote} isDisabled={submitting}>
              <Label>{t('availability.noteLabel')}</Label>
              <Input placeholder={t('availability.notePlaceholder')} maxLength={200} />
            </TextField>
          </fieldset>
        </div>

        <aside className="av2-preview" aria-label={t('availability.v2.previewTitle')}>
          <p className="av2-preview-eyebrow">{t('availability.v2.previewTitle')}</p>
          <div className="av2-mini" aria-hidden>
            <div className="av2-mini-scale">
              <span>08</span>
              <span>14</span>
              <span>20</span>
            </div>
            {WEEKDAYS.map((day) => {
              const on = days.includes(day.id) && rangeEnd > rangeStart
              const top = ((rangeStart - 8) / 12) * 100
              const height = ((rangeEnd - rangeStart) / 12) * 100
              return (
                <div key={day.id} className={`av2-mini-col${on ? ' is-on' : ''}`}>
                  <div className="av2-mini-track">
                    {on ? <span className="av2-mini-bar" style={{ top: `${top}%`, height: `${height}%` }} /> : null}
                  </div>
                  <span className="av2-mini-label">{t(`availability.weekdaysShort.${day.key}`)}</span>
                </div>
              )
            })}
          </div>

          <div className="av2-preview-total">
            <strong className={tooMany ? 'is-danger' : ''}>{previewCount}</strong>
            <span>
              {t('availability.v2.previewUnit', { count: previewCount })}
              <small>
                {t('availability.v2.previewSub', {
                  range: `${fromHour}–${toHour}`,
                  weeks: t('availability.weeks', { count: weeks }),
                })}
              </small>
            </span>
          </div>

          {tooMany ? (
            <p className="av2-preview-msg is-danger">{t('availability.rangeTooLarge')}</p>
          ) : previewCount === 0 ? (
            <p className="av2-preview-msg">{t('availability.previewEmpty')}</p>
          ) : null}
          {weeklyError ? <p className="av2-preview-msg is-danger">{weeklyError}</p> : null}

          <Button
            type="submit"
            variant="primary"
            fullWidth
            className="av2-publish"
            isPending={submitting}
            isDisabled={previewCount === 0 || tooMany}
          >
            {!submitting ? <Send size={15} aria-hidden /> : null}
            {submitting ? t('availability.publishing') : t('availability.publishWeekly')}
          </Button>
          <p className="av2-preview-note">{t('availability.v2.previewNote')}</p>
        </aside>
      </form>

      <div className="av2-week">
        <div className="av2-week-head">
          <div>
            <h2>{t('availability.calendar')}</h2>
            <p>
              {shortDate(weekDays[0])} – {shortDate(weekEnd)}.{weekEnd.getFullYear()}
              <span className="av2-week-count is-free">{t('availability.freeCount', { count: weekCounts.free })}</span>
              <span className="av2-week-count is-busy">{t('availability.busyCount', { count: weekCounts.busy })}</span>
            </p>
          </div>
          <div className="av2-week-nav">
            <button
              type="button"
              className="av2-nav-btn"
              onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
              disabled={weekOffset === 0}
              aria-label={t('availability.v2.prevWeek')}
            >
              <ChevronLeft size={16} />
            </button>
            <button type="button" className="av2-nav-today" onClick={() => setWeekOffset(0)} disabled={weekOffset === 0}>
              {t('availability.v2.today')}
            </button>
            <button
              type="button"
              className="av2-nav-btn"
              onClick={() => setWeekOffset((w) => Math.min(12, w + 1))}
              aria-label={t('availability.v2.nextWeek')}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="av2-legend">
          <span><i className="is-free" />{t('availability.v2.legendFree')}</span>
          <span><i className="is-busy" />{t('availability.v2.legendBusy')}</span>
          <span><i className="is-new" />{t('availability.v2.legendNew')}</span>
          <span className="av2-legend-hint">{t('availability.v2.gridHint')}</span>
        </div>

        {loading && slots.length === 0 ? (
          <RowsSkeleton rows={4} />
        ) : (
          <div className="av2-grid-scroll">
            <div className="av2-grid" role="grid" aria-label={t('availability.calendar')}>
              <div className="av2-corner" />
              {weekDays.map((d) => {
                const key = toInputDate(d)
                return (
                  <div key={key} className={`av2-col-head${key === todayKey ? ' is-today' : ''}`} role="columnheader">
                    <span>{dayShort(d)}</span>
                    <strong>{d.getDate()}</strong>
                  </div>
                )
              })}
              {gridHours.map((hour) => (
                <div key={hour} className="av2-row" role="row">
                  <div className="av2-hour" role="rowheader">{hour}</div>
                  {weekDays.map((d) => {
                    const date = toInputDate(d)
                    const key = `${date}|${hour}`
                    const slot = byKey.get(key)
                    const past = new Date(`${date}T${hour}:00`).getTime() <= nowMs
                    const isNew = newKeys.includes(key)
                    let state = 'empty'
                    if (slot) state = isBusy(slot) ? 'busy' : isFutureFree(slot) ? 'free' : 'past'
                    else if (past) state = 'past'
                    if (isNew) state = 'new'
                    const selected = slot && slot.id === selectedSlotId
                    const disabled = state === 'past' || state === 'busy'
                    const label = `${dayName(d)} ${shortDate(d)} ${hour}`
                    return (
                      <button
                        key={key}
                        type="button"
                        role="gridcell"
                        className={`av2-cell is-${state}${selected ? ' is-selected' : ''}${date === todayKey ? ' is-today' : ''}`}
                        onClick={() => onCellPress(date, hour)}
                        disabled={disabled}
                        aria-pressed={state === 'new' || Boolean(selected)}
                        aria-label={`${label} · ${
                          state === 'free'
                            ? t('availability.v2.cellFree')
                            : state === 'busy'
                              ? t('availability.v2.cellBusy')
                              : state === 'new'
                                ? t('availability.v2.cellNew')
                                : state === 'past'
                                  ? t('availability.cal.statusPast')
                                  : t('availability.v2.addAria')
                        }`}
                      >
                        {state === 'free' ? (
                          <span>{selected ? <Trash2 size={12} aria-hidden /> : null}{t('availability.v2.cellFree')}</span>
                        ) : state === 'busy' ? (
                          <span>{t('availability.v2.cellBusy')}</span>
                        ) : state === 'new' ? (
                          <span><Check size={12} strokeWidth={3} aria-hidden />{t('availability.v2.cellNew')}</span>
                        ) : state === 'empty' ? (
                          <Plus size={13} aria-hidden className="av2-cell-plus" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && weekCounts.free + weekCounts.busy === 0 && newKeys.length === 0 ? (
          <p className="av2-week-empty">{t('availability.v2.emptyWeek')}</p>
        ) : null}

        {extraError ? <p className="ds-error">{extraError}</p> : null}

        <div className={`av2-bar${newKeys.length || selectedSlot ? ' is-active' : ''}`}>
          {newKeys.length ? (
            <>
              <p>
                <span className="av2-bar-dot is-new" aria-hidden />
                {t('availability.v2.newSelected', { count: newKeys.length })}
              </p>
              <div className="av2-bar-actions">
                <Button size="sm" variant="ghost" onPress={() => setNewKeys([])} isDisabled={submitting}>
                  <X size={14} aria-hidden />
                  {t('availability.v2.cancel')}
                </Button>
                <Button size="sm" variant="primary" isPending={submitting} onPress={() => void onAddSelected()}>
                  {submitting ? t('availability.adding') : t('availability.publishHours', { count: newKeys.length })}
                </Button>
              </div>
            </>
          ) : selectedSlot ? (
            <>
              <p>
                <span className="av2-bar-dot is-free" aria-hidden />
                {t('availability.v2.slotFree', { slot: slotLabel(selectedSlot.startAt) })}
              </p>
              <div className="av2-bar-actions">
                <Button size="sm" variant="ghost" onPress={() => setSelectedSlotId('')}>
                  {t('availability.v2.cancel')}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  isPending={busyId === selectedSlot.id}
                  onPress={() => setDeleteTarget(selectedSlot)}
                >
                  <Trash2 size={14} aria-hidden />
                  {t('availability.v2.deleteHour')}
                </Button>
              </div>
            </>
          ) : (
            <p className="av2-bar-hint">{t('availability.v2.barHint')}</p>
          )}
        </div>
      </div>

      <ConfirmActionDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void onDelete()}
        pending={Boolean(busyId)}
        title={t('availability.deleteTitle')}
        description={t('availability.deleteDesc', { time: deleteTarget ? slotLabel(deleteTarget.startAt) : '' })}
        confirmLabel={t('availability.deleteConfirm')}
      />
    </section>
  )
}
