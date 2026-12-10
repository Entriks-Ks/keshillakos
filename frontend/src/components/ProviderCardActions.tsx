import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Globe, Mail, MessageCircle, Phone } from 'lucide-react'
import { toMatchLanguage } from '../api/match'
import type { MarketplaceProvider } from '../api/providerProfiles'
import { useAuth } from '../auth/AuthContext'
import SendRequestButton from './SendRequestButton'
import StartChatButton from './StartChatButton'
<<<<<<< Updated upstream
import { formatEuro, formatSlot } from '../utils/khFormat'
=======
>>>>>>> Stashed changes

type Props = {
  provider: MarketplaceProvider
  profilePath: string
  need: string
}

export default function ProviderCardActions({ provider, profilePath, need }: Props) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const isOwn = Boolean(user && user.uid === provider.uid)
  const phone = provider.publicPhone?.trim()
  const email = provider.publicEmail?.trim()
  const website = provider.website?.trim()

  const nextSlot = provider.nextSlotAt ? formatSlot(provider.nextSlotAt, t) : ''
  const intake = {
    need,
    location: provider.location || '',
    language: toMatchLanguage(provider.languages[0]),
    urgency: 'flexible' as const,
    contact: 'chat' as const,
  }

  return (
    <div className={`tt-dir-actions pc-actions kh-pc-act${phone ? ' has-call' : ''}`}>
      <span className="kh-pc-from">
        {provider.priceFrom != null ? (
          <>{t('kh.card.from')}<strong>{formatEuro(provider.priceFrom)}</strong></>
        ) : (
          <strong className="is-quote">{t('kh.card.priceOnRequest')}</strong>
        )}
      </span>
      <span className="kh-pc-next">{nextSlot ? t('kh.card.next', { when: nextSlot }) : t('kh.card.noSlot')}</span>

<<<<<<< Updated upstream
      <div className="kh-pc-primary" onClick={(e) => e.stopPropagation()}>
        {isOwn ? (
          <span className="kh-btn kh-btn-primary is-disabled" aria-disabled="true" title={t('cards.ownProfile')}>
            {t('kh.card.request')}
          </span>
        ) : (
          <SendRequestButton
            providerUid={provider.uid}
            providerId={provider.id}
            providerName={provider.name}
            categoryId={provider.categories[0]}
            compact
            ctaLabel={t('kh.card.request')}
            ctaIcon="calendar"
            intake={intake}
          />
        )}
      </div>
=======
      <div className="tt-dir-actions-secondary">
        <div className="tt-dir-action-slot" onClick={(e) => e.stopPropagation()}>
          {email ? (
            <a className="tt-dir-action is-icon" href={`mailto:${email}`} aria-label={t('card.contact')}>
              <Mail size={18} aria-hidden />
              <span className="tt-dir-action-text">{t('card.contact')}</span>
            </a>
          ) : isOwn ? (
            <span className="tt-dir-action is-icon" aria-disabled="true" aria-label={t('card.contact')} title={t('cards.ownProfile')}>
              <Mail size={18} aria-hidden />
              <span className="tt-dir-action-text">{t('card.contact')}</span>
            </span>
          ) : (
            <SendRequestButton
              providerUid={provider.uid}
              providerId={provider.id}
              providerName={provider.name}
              categoryId={provider.categories[0]}
              compact
              ctaLabel={t('card.contact')}
              ctaIcon="mail"
              intake={{
                need,
                location: provider.location || '',
                language: toMatchLanguage(provider.languages[0]),
                urgency: 'flexible',
                contact: 'chat',
              }}
            />
          )}
        </div>
>>>>>>> Stashed changes

      <Link className="kh-btn kh-btn-outline pc-profile-link" to={profilePath} onClick={(e) => e.stopPropagation()}>
        {t('kh.card.profile')}
      </Link>

      <div className="tt-dir-actions-secondary kh-pc-icons">
        {phone ? (
          <a className="tt-dir-action is-icon" href={`tel:${phone.replace(/\s+/g, '')}`} aria-label={t('card.call')} onClick={(e) => e.stopPropagation()}>
            <Phone size={17} aria-hidden />
            <span className="tt-dir-action-text">{t('card.call')}</span>
          </a>
        ) : null}
        {email ? (
          <a className="tt-dir-action is-icon" href={`mailto:${email}`} aria-label={t('card.contact')} onClick={(e) => e.stopPropagation()}>
            <Mail size={17} aria-hidden />
            <span className="tt-dir-action-text">{t('card.contact')}</span>
          </a>
        ) : null}
        {website ? (
          <a
            className="tt-dir-action is-icon"
            href={website.startsWith('http') ? website : `https://${website}`}
            target="_blank"
            rel="noreferrer"
            aria-label={t('cards.website')}
            onClick={(e) => e.stopPropagation()}
          >
<<<<<<< Updated upstream
            <Globe size={17} aria-hidden />
            <span className="tt-dir-action-text">{t('cards.website')}</span>
          </a>
        ) : null}
        <div className="tt-dir-action-slot" onClick={(e) => e.stopPropagation()}>
          {isOwn ? (
            <span className="tt-dir-action is-icon" aria-disabled="true" aria-label={t('cards.liveChat')} title={t('cards.ownProfile')}>
              <MessageCircle size={17} aria-hidden />
=======
            <Globe size={18} aria-hidden />
            <span className="tt-dir-action-text">{t('cards.website')}</span>
          </a>
        ) : (
          <Link
            className="tt-dir-action is-icon"
            to={profilePath}
            aria-label={t('cards.website')}
            onClick={(e) => e.stopPropagation()}
          >
            <Globe size={18} aria-hidden />
            <span className="tt-dir-action-text">{t('cards.website')}</span>
          </Link>
        )}

        <div className="tt-dir-action-slot" onClick={(e) => e.stopPropagation()}>
          {isOwn ? (
            <span className="tt-dir-action is-icon" aria-disabled="true" aria-label={t('cards.liveChat')} title={t('cards.ownProfile')}>
              <MessageCircle size={18} aria-hidden />
>>>>>>> Stashed changes
              <span className="tt-dir-action-text">{t('cards.liveChat')}</span>
            </span>
          ) : (
            <StartChatButton
              providerUid={provider.uid}
              providerName={provider.name}
              compact
              hideGuestHint
              label={t('cards.liveChat')}
              className="tt-dir-action is-icon"
            />
          )}
        </div>
      </div>
    </div>
  )
}
