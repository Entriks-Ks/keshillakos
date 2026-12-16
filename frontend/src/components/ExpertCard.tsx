import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { routePath } from '../routes/routeMap'
import { Award, Building2, Check, MapPin, Scale, Video } from 'lucide-react'
import type { DirectoryExpert, MarketplaceProvider } from '../api/providerProfiles'
import { directoryCompareUid, useCompareLawyers } from '../hooks/useCompareLawyers'
import { humanLabels } from '../utils/displayLabels'
import { providerPath } from '../utils/publicPaths'
import LawyerAvatar from './LawyerAvatar'
import ProviderCardActions from './ProviderCardActions'
import { CardMeta, CardShell, CardTitle, ProviderDescription, ProviderTags, RatingMeta } from './ProviderCardParts'
import { isProviderVerified } from './providerCardUtils'

type Props = {
  provider: MarketplaceProvider
}

export function DirectoryExpertCard({ expert }: { expert: DirectoryExpert }) {
  const { t } = useTranslation()
  const { isLawyerSelected, toggleLawyer } = useCompareLawyers()
  const compareUid = directoryCompareUid(expert.id)
  const compared = isLawyerSelected(compareUid)
  const profilePath = routePath('lawyer', { params: { slug: expert.id } })
  const location = expert.municipality === expert.region ? expert.municipality : `${expert.municipality} · ${expert.region}`
  return (
    <CardShell
      href={profilePath}
      label={expert.fullName}
      media={<LawyerAvatar name={expert.fullName} seed={expert.id} />}
      footer={<Link className="pc-read-more" to={profilePath}>{t('lawyerDirectory.profile')}</Link>}
    >
      <CardTitle
        to={profilePath}
        action={(
          <button
            type="button"
            className={`pc-compare-toggle${compared ? ' is-selected' : ''}`}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              toggleLawyer(compareUid, {
                name: expert.fullName,
                title: t(`lawyerDirectory.professions.${expert.profession ?? 'lawyer'}`),
              })
            }}
            aria-pressed={compared}
            title={compared ? t('cards.compareRemove') : t('cards.compareAdd')}
          >
            {compared ? <Check size={12} aria-hidden /> : <Scale size={12} aria-hidden />}
            <span>{compared ? t('cards.compared') : t('cards.compare')}</span>
          </button>
        )}
      >
        {expert.fullName}
      </CardTitle>
      <p className="pc-subtitle">
        {t(`lawyerDirectory.professions.${expert.profession ?? 'lawyer'}`)} · {t(expert.source === 'arbk' ? 'lawyerDirectory.listedArbk' : 'lawyerDirectory.listed')}
      </p>
      <CardMeta>
        <li><MapPin size={14} aria-hidden />{location}</li>
        {expert.licenseNumber ? <li>{t('lawyerDirectory.license', { value: expert.licenseNumber })}</li> : null}
        {expert.registrationStatus ? <li>{t('lawyerDirectory.status', { value: expert.registrationStatus })}</li> : null}
      </CardMeta>
      {expert.officeAddress ? <p className="pc-desc">{expert.officeAddress}</p> : null}
      {expert.professionalPhones?.length ? <p className="pc-desc">{expert.professionalPhones.join(' · ')}</p> : null}
      {expert.professionalEmails?.length ? <p className="pc-desc break-all">{expert.professionalEmails.join(' · ')}</p> : null}
    </CardShell>
  )
}

export default function ExpertCard({ provider }: Props) {
  const [expanded, setExpanded] = useState(false)
  const { t } = useTranslation()
  const { isLawyerSelected, toggleLawyer } = useCompareLawyers()
  const compared = isLawyerSelected(provider.uid)
  const profilePath = providerPath(provider)
  const specialties = humanLabels(
    [...provider.specializations, ...provider.categoryLabels],
    provider.categories,
  )
  const description = (provider.description || provider.experience || '').trim()
  const verified = isProviderVerified(provider)
  const title = provider.title?.trim()
  const subtitle = title || specialties[0] || t('role.expert')
  const tags = title ? specialties : specialties.slice(1)
  const experienceLabel = provider.yearsOfExperience != null
    ? t('cards.experience', { count: provider.yearsOfExperience })
    : null

  return (
    <CardShell
      href={profilePath}
      label={t('cards.viewProfileNamed', { name: provider.name })}
      mediaKind="person"
      media={<LawyerAvatar name={provider.name} seed={provider.uid} photo={provider.photoUrl} />}
      footer={<ProviderCardActions provider={provider} profilePath={profilePath} need={provider.title || provider.name} />}
    >
      <CardTitle
        to={profilePath}
        verified={verified ? t('compare.verified') : undefined}
        action={(
          <button
            type="button"
            className={`pc-compare-toggle${compared ? ' is-selected' : ''}`}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              toggleLawyer(provider.uid, {
                name: provider.name,
                photoUrl: provider.photoUrl,
                title: subtitle,
              })
            }}
            aria-pressed={compared}
            title={compared ? t('cards.compareRemove') : t('cards.compareAdd')}
          >
            {compared ? <Check size={12} aria-hidden /> : <Scale size={12} aria-hidden />}
            <span>{compared ? t('cards.compared') : t('cards.compare')}</span>
          </button>
        )}
      >
        {provider.name}
      </CardTitle>
      <p className="pc-subtitle">{subtitle}</p>

      <CardMeta>
        {provider.location ? (
          <li>
            <MapPin size={14} aria-hidden />
            {provider.location}
          </li>
        ) : null}
        <RatingMeta average={provider.ratingAverage ?? 0} count={provider.ratingCount ?? 0} href={profilePath} />
        {experienceLabel ? (
          <li>
            <Award size={14} aria-hidden />
            {experienceLabel}
          </li>
        ) : null}
        {provider.companyName ? (
          <li>
            <Building2 size={14} aria-hidden />
            {provider.companyName}
          </li>
        ) : null}
        {provider.modes.includes('online') ? (
          <li>
            <Video size={14} aria-hidden />
            {t('cards.online')}
          </li>
        ) : null}
      </CardMeta>

      {description ? (
        <ProviderDescription text={description} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
      ) : null}

      <ProviderTags items={tags} max={4} />
    </CardShell>
  )
}
