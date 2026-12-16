import { useState, useEffect, useCallback, useId, memo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation, Trans } from 'react-i18next'
import {
  RotateCw,
  TrendingUp,
  Scale,
  Briefcase,
  GraduationCap,
  Clock,
  Star,
  Users,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import {
  fetchProviderTrustRecommendations,
  type ProviderTrustRecommendationsResponse,
  type TrustRecommendation,
} from '../../api/aiChat'
import './AiTrustRecommendationsCard.css'

interface AiTrustRecommendationsCardProps {
  providerUid?: string
  isCompany?: boolean
  className?: string
  compact?: boolean
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  license: Scale,
  services: Briefcase,
  experience: GraduationCap,
  availability: Clock,
  reputation: Star,
  team: Users,
  profile: ShieldCheck,
}

const RING_R = 52
const RING_C = 2 * Math.PI * RING_R

/** Trust score as a ring: the solid arc is today's score, the dashed arc what the steps below add. */
function ScoreRing({ current, potential, label }: { current: number; potential: number; label: string }) {
  const clamp = (value: number) => Math.max(0, Math.min(100, value))
  const now = clamp(current)
  const next = clamp(Math.max(potential, current))
  return (
    <div className="kk-ai2-ring" role="img" aria-label={`${label}: ${now}%`}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle className="kk-ai2-ring-track" cx="60" cy="60" r={RING_R} />
        <circle
          className="kk-ai2-ring-next"
          cx="60"
          cy="60"
          r={RING_R}
          strokeDasharray={`${(next / 100) * RING_C} ${RING_C}`}
        />
        <circle
          className="kk-ai2-ring-now"
          cx="60"
          cy="60"
          r={RING_R}
          strokeDasharray={`${(now / 100) * RING_C} ${RING_C}`}
        />
      </svg>
      <span className="kk-ai2-ring-value">
        <strong>{now}%</strong>
        <span>{label}</span>
      </span>
    </div>
  )
}

export const AiTrustRecommendationsCard = memo(function AiTrustRecommendationsCard({
  providerUid,
  isCompany = false,
  className = '',
  compact = false,
}: AiTrustRecommendationsCardProps) {
  const { t } = useTranslation()
  const titleId = useId()
  const [data, setData] = useState<ProviderTrustRecommendationsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const response = await fetchProviderTrustRecommendations(providerUid, {
        refresh: isRefresh,
      })
      setData(response)
    } catch (err) {
      console.warn('Could not load AI trust recommendations:', err)
      setError('ai.recs.loadError')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [providerUid])

  useEffect(() => {
    void loadData(false)
  }, [loadData])

  const rootClass = `kk-ai2${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`

  if (loading && !data) {
    return (
      <section className={`${rootClass} is-loading`} aria-busy="true">
        <div className="kk-ai2-head">
          <span className="kk-ai2-skel kk-ai2-skel--ring" />
          <span className="kk-ai2-skel-lines">
            <span className="kk-ai2-skel" style={{ width: '30%' }} />
            <span className="kk-ai2-skel" style={{ width: '65%', height: 22 }} />
            <span className="kk-ai2-skel" style={{ width: '80%' }} />
          </span>
        </div>
        <div className="kk-ai2-body">
          <span className="kk-ai2-skel kk-ai2-skel--row" />
          <span className="kk-ai2-skel kk-ai2-skel--row" />
        </div>
      </section>
    )
  }

  if (error && !data) {
    return null
  }

  if (!data || data.recommendations.length === 0) {
    if (data && data.currentScore >= 95) {
      return (
        <section className={`${rootClass} is-max`}>
          <div className="kk-ai2-head">
            <span className="kk-ai2-max-icon" aria-hidden>
              <CheckCircle2 size={26} />
            </span>
            <div className="kk-ai2-intro">
              <span className="kk-ai2-eyebrow"><Sparkles size={13} aria-hidden />{t('ai.recs.eyebrow')}</span>
              <h3>{t('ai.recs.maxTitle', { score: data.currentScore })}</h3>
              <p>{t('ai.recs.maxDesc')}</p>
            </div>
          </div>
        </section>
      )
    }
    return null
  }

  const companyView = isCompany || data.isCompany
  // Backend recommendation copy is Albanian only; translate known ids and fall back to its text.
  const recText = (rec: TrustRecommendation, field: 'title' | 'description' | 'action') => {
    const fallback = field === 'action' ? rec.actionLabel : rec[field]
    const variant = rec.id === 'verify_license' && data.isCompany && field !== 'action' ? `${field}Company` : field
    return t(`ai.recs.items.${rec.id}.${variant}`, { defaultValue: fallback })
  }

  return (
    <section className={rootClass} aria-labelledby={titleId}>
      {/* Dark head: score ring, title and refresh */}
      <div className="kk-ai2-head">
        <ScoreRing current={data.currentScore} potential={data.potentialScore} label={t('ai.recs.current')} />

        <div className="kk-ai2-intro">
          <span className="kk-ai2-eyebrow">
            <Sparkles size={13} aria-hidden />
            {t('ai.recs.eyebrow')}
          </span>
          <h3 id={titleId}>{companyView ? t('ai.recs.titleCompany') : t('ai.recs.titleProvider')}</h3>
          <p>
            <Trans
              i18nKey="ai.recs.desc"
              values={{ score: data.potentialScore }}
              components={{ strong: <strong /> }}
            />
          </p>
          <div className="kk-ai2-scores">
            <span className="kk-ai2-chip">
              {t('ai.recs.potential')} <strong>{data.potentialScore}%</strong>
            </span>
            {data.potentialGain > 0 && (
              <span className="kk-ai2-chip is-gain">
                <TrendingUp size={14} aria-hidden />
                {t('ai.recs.gain', { gain: data.potentialGain })}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData(true)}
          disabled={refreshing}
          className="kk-ai2-refresh"
          title={t('ai.recs.refreshTitle')}
          aria-label={t('ai.recs.refreshAria')}
        >
          <RotateCw size={15} className={refreshing ? 'animate-spin' : ''} aria-hidden />
          <span>{refreshing ? t('ai.recs.analyzing') : t('ai.recs.refresh')}</span>
        </button>
      </div>

      <div className="kk-ai2-body">
        {data.aiInsight && (
          <blockquote className="kk-ai2-insight">
            <span className="kk-ai2-insight-icon" aria-hidden>
              <Lightbulb size={18} />
            </span>
            <p>{data.aiInsight}</p>
          </blockquote>
        )}

        <ol className="kk-ai2-list">
          {data.recommendations.map((rec: TrustRecommendation, index) => {
            const Icon = CATEGORY_ICONS[rec.category] || ShieldCheck
            const priorityLabel = rec.priority === 'critical'
              ? t('ai.recs.priority.critical')
              : rec.priority === 'recommended'
                ? t('ai.recs.priority.recommended')
                : t('ai.recs.priority.optional')
            return (
              <li key={rec.id} className={`kk-ai2-item is-${rec.priority}`}>
                <span className="kk-ai2-item-icon" aria-hidden>
                  <Icon size={19} />
                  <span className="kk-ai2-item-n">{index + 1}</span>
                </span>

                <div className="kk-ai2-item-body">
                  <div className="kk-ai2-item-tags">
                    <span className="kk-ai2-tag">
                      {rec.priority === 'critical' && <AlertTriangle size={12} aria-hidden />}
                      {priorityLabel}
                    </span>
                    <span className="kk-ai2-impact">
                      {typeof rec.impactPoints === 'number'
                        ? t('ai.recs.impact', { count: rec.impactPoints })
                        : rec.impact}
                    </span>
                  </div>
                  <h4>{recText(rec, 'title')}</h4>
                  <p>{recText(rec, 'description')}</p>
                </div>

                <Link to={rec.actionPath} className="kk-ai2-action">
                  {recText(rec, 'action')}
                  <ArrowRight size={15} aria-hidden />
                </Link>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
})
