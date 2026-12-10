import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BadgeCheck, ExternalLink, Info, Mail, MapPin, MessageCircle, Phone, Scale } from 'lucide-react'
import { fetchDirectoryLawyer, type DirectoryLawyerProfile } from '../api/providerProfiles'
import SiteNav from '../components/SiteNav'
import SiteFooter from '../components/SiteFooter'
import { dateLocale } from '../i18n'
import { routePath } from '../routes/routeMap'
import { usePageMeta } from '../routes/pageMeta'
import './DirectoryLawyerPage.css'

function initials(name: string) {
  const parts = name.trim().split(/\s+/u).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/**
 * Profile page for a lawyer listed from the public OAK register. It shows only what the register holds and says
 * plainly that the lawyer has not joined Keshillohu: no services, fees or reviews are implied.
 */
export default function DirectoryLawyerPage() {
  const { t, i18n } = useTranslation()
  const { slug = '' } = useParams()
  const [lawyer, setLawyer] = useState<DirectoryLawyerProfile | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')

  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    fetchDirectoryLawyer(slug, controller.signal)
      .then((data) => {
        setLawyer(data)
        setState('ready')
      })
      .catch(() => {
        if (!controller.signal.aborted) setState('missing')
      })
    return () => controller.abort()
  }, [slug])

  const arbk = lawyer?.source === 'arbk'
  const professionLabel = t(`lawyerDirectory.professions.${lawyer?.profession ?? 'lawyer'}`)
  const place = lawyer ? (lawyer.municipality === lawyer.region ? lawyer.municipality : `${lawyer.municipality}, ${lawyer.region}`) : ''
  usePageMeta(lawyer ? {
    title: `${lawyer.fullName} · ${professionLabel}`,
    description: arbk
      ? t('lawyerDirectory.metaDescriptionArbk', { name: lawyer.fullName, profession: professionLabel, place })
      : t('lawyerDirectory.metaDescription', { name: lawyer.fullName, place }),
  } : null)

  const findLawyers = routePath('experts', { search: 'categoryId=law' })
  const collected = lawyer
    ? new Date(lawyer.collectedAt).toLocaleDateString(dateLocale(i18n.language), { day: 'numeric', month: 'long', year: 'numeric' })
    : ''
  const hasContacts = Boolean(lawyer && (lawyer.officeAddress || lawyer.professionalPhones?.length || lawyer.professionalEmails?.length))
  const contactsPublic = Boolean(lawyer && ('officeAddress' in lawyer || 'professionalPhones' in lawyer))

  return (
    <div className="kh-page kdl">
      <SiteNav />
      <main>
        <div className="kh-container kdl-wrap">
          <Link to={findLawyers} className="kdl-back">
            <ArrowLeft size={16} aria-hidden />
            {t('lawyerDirectory.back')}
          </Link>

          {state === 'loading' ? (
            <div className="kdl-skeleton" aria-busy="true">
              <span />
              <span />
              <span />
            </div>
          ) : state === 'missing' || !lawyer ? (
            <section className="kdl-card kdl-missing">
              <h1>{t('lawyerDirectory.notFoundTitle')}</h1>
              <p>{t('lawyerDirectory.notFoundText')}</p>
              <Link to={findLawyers} className="kdl-btn kdl-btn-primary">
                {t('lawyerDirectory.helpBtn')}
                <ArrowRight size={16} aria-hidden />
              </Link>
            </section>
          ) : (
            <div className="kdl-grid">
              <div className="kdl-main">
                <section className="kdl-card kdl-hero">
                  <div className="kdl-avatar" aria-hidden>
                    {initials(lawyer.fullName)}
                  </div>
                  <div className="kdl-hero-copy">
                    <p className="kdl-kicker">
                      <Scale size={15} aria-hidden />
                      {professionLabel} · {t(arbk ? 'lawyerDirectory.listedArbk' : 'lawyerDirectory.listed')}
                    </p>
                    <h1>{lawyer.fullName}</h1>
                    <ul className="kdl-chips">
                      <li>
                        <MapPin size={14} aria-hidden />
                        {place}
                      </li>
                      {lawyer.licenseNumber ? <li>{t('lawyerDirectory.license', { value: lawyer.licenseNumber })}</li> : null}
                      {lawyer.registrationStatus ? (
                        <li>
                          <BadgeCheck size={14} aria-hidden />
                          {lawyer.registrationStatus}
                        </li>
                      ) : null}
                    </ul>
                  </div>
                </section>

                <p className="kdl-notice">
                  <Info size={18} aria-hidden />
                  <span>{t(arbk ? 'lawyerDirectory.noticeArbk' : 'lawyerDirectory.notice')}</span>
                </p>

                <section className="kdl-card">
                  <h2>{t('lawyerDirectory.detailsTitle')}</h2>
                  <dl className="kdl-details">
                    {lawyer.legalName && lawyer.legalName !== lawyer.fullName ? (
                      <div>
                        <dt>{t('lawyerDirectory.legalNameLabel')}</dt>
                        <dd>{lawyer.legalName}</dd>
                      </div>
                    ) : null}
                    {lawyer.nui ? (
                      <div>
                        <dt>{t('lawyerDirectory.nuiLabel')}</dt>
                        <dd>{lawyer.nui}</dd>
                      </div>
                    ) : null}
                    {lawyer.licenseNumber ? (
                      <div>
                        <dt>{t('lawyerDirectory.licenseLabel')}</dt>
                        <dd>{lawyer.licenseNumber}</dd>
                      </div>
                    ) : null}
                    {lawyer.registrationStatus ? (
                      <div>
                        <dt>{t(arbk ? 'lawyerDirectory.statusLabelArbk' : 'lawyerDirectory.statusLabel')}</dt>
                        <dd>{lawyer.registrationStatus}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>{t('lawyerDirectory.municipalityLabel')}</dt>
                      <dd>{lawyer.municipality}</dd>
                    </div>
                    <div>
                      <dt>{t('lawyerDirectory.regionLabel')}</dt>
                      <dd>{lawyer.region}</dd>
                    </div>
                    {lawyer.officeAddress ? (
                      <div>
                        <dt>{t('lawyerDirectory.office')}</dt>
                        <dd>{lawyer.officeAddress}</dd>
                      </div>
                    ) : null}
                    {lawyer.professionalPhones?.length ? (
                      <div>
                        <dt>{t('lawyerDirectory.phone')}</dt>
                        <dd className="kdl-links">
                          {lawyer.professionalPhones.map((phone) => (
                            <a key={phone} href={`tel:${phone}`}>
                              <Phone size={14} aria-hidden />
                              {phone}
                            </a>
                          ))}
                        </dd>
                      </div>
                    ) : null}
                    {lawyer.professionalEmails?.length ? (
                      <div>
                        <dt>{t('lawyerDirectory.email')}</dt>
                        <dd className="kdl-links">
                          {lawyer.professionalEmails.map((email) => (
                            <a key={email} href={`mailto:${email}`}>
                              <Mail size={14} aria-hidden />
                              {email}
                            </a>
                          ))}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  {!contactsPublic && !hasContacts ? <p className="kdl-muted">{t(arbk ? 'lawyerDirectory.contactsHiddenArbk' : 'lawyerDirectory.contactsHidden')}</p> : null}
                  <div className="kdl-source">
                    <span>
                      {t('lawyerDirectory.collected')} {collected}
                    </span>
                    <a href={lawyer.sourceUrl} target="_blank" rel="noopener noreferrer">
                      {t(arbk ? 'lawyerDirectory.sourceLinkArbk' : 'lawyerDirectory.sourceLink')}
                      <ExternalLink size={14} aria-hidden />
                    </a>
                  </div>
                </section>
              </div>

              <aside className="kdl-side">
                <section className="kdl-card kdl-claim">
                  <h2>{t('lawyerDirectory.claimTitle')}</h2>
                  <p>{t('lawyerDirectory.claimText')}</p>
                  <Link to={routePath('register')} className="kdl-btn kdl-btn-primary">
                    {t('lawyerDirectory.claimBtn')}
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                </section>
                <section className="kdl-card">
                  <h2>{t('lawyerDirectory.helpTitle')}</h2>
                  <p>{t('lawyerDirectory.helpText')}</p>
                  <div className="kdl-actions">
                    <Link to={findLawyers} className="kdl-btn kdl-btn-dark">
                      {t('lawyerDirectory.helpBtn')}
                    </Link>
                    <Link to={routePath('aiAssistant')} className="kdl-btn kdl-btn-ghost">
                      <MessageCircle size={16} aria-hidden />
                      {t('lawyerDirectory.askBtn')}
                    </Link>
                  </div>
                </section>
              </aside>
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
