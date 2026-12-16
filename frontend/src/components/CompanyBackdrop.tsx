import { useEffect, useState } from 'react'
import './CompanyBackdrop.css'

type Period = 'morning' | 'day' | 'evening' | 'night'

/** The part of the day on the person's own clock. */
function periodOf(date = new Date()): Period {
  const hour = date.getHours()
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'day'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

/**
 * Soft band across the top of every dashboard page. Its colour follows the time of day: a warm
 * sunrise in the morning, clear blue by day, dusk in the evening and a starry indigo at night.
 * Static and decorative only.
 */
export default function CompanyBackdrop() {
  const [period, setPeriod] = useState<Period>(periodOf)

  useEffect(() => {
    // Check again every few minutes, so a page left open moves on with the day.
    const timer = window.setInterval(() => setPeriod(periodOf()), 5 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="kh-company-backdrop" data-period={period} aria-hidden>
      <span className="kh-cb-sky" />
      <span className="kh-cb-orb" />
    </div>
  )
}
