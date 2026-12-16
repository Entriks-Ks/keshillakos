import ProfileAvatar from './ProfileAvatar'
import './LawyerAvatar.css'

/** Six calm tints that sit with the site palette; each pairs a soft ground with a dark ink of the same hue. */
const TONES = 6

function toneOf(seed: string) {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return Math.abs(hash) % TONES
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase() || '?'
}

type Props = {
  name: string
  /** Stable id that picks the tint, so a lawyer keeps the same colour everywhere. */
  seed: string
  photo?: string | null
  /** Pixel size; leave out to fill the parent box. */
  size?: number
  className?: string
}

/**
 * A lawyer's photo, or a monogram tile when there is none (most lawyers from the OAK register),
 * in place of the gradient default avatars.
 */
export default function LawyerAvatar({ name, seed, photo, size, className }: Props) {
  const style = size ? { width: size, height: size, fontSize: Math.round(size * 0.36) } : undefined
  const classes = `kh-lawyer-avatar${className ? ` ${className}` : ''}`
  if (photo) {
    return (
      <span className={`${classes} has-photo`} style={style}>
        <ProfileAvatar src={photo} seed={seed} size="fill" alt="" />
      </span>
    )
  }
  return (
    <span className={`${classes} tone-${toneOf(seed)}`} style={style} aria-hidden>
      {initialsOf(name)}
    </span>
  )
}
