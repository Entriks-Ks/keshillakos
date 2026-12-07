import type { Locale } from '../routes/routeMap'

export type ProfessionGroupItem = {
  id: string
  categorySlug: string
  title: Record<Locale, string>
  examples: Record<Locale, string>
  requiresLicense: boolean
  professions: Array<{
    name: Record<Locale, string>
    query: string
    requiresLicense: boolean
  }>
}

/**
 * Core advisory profession taxonomy (PDF brief ch. 06).
 * Mapped to live backend category slugs so links open pre-filtered results cleanly.
 */
export const PROFESSION_TAXONOMY: ProfessionGroupItem[] = [
  {
    id: 'law',
    categorySlug: 'legal-services',
    title: { sq: 'Drejtësi', en: 'Law', de: 'Recht' },
    examples: {
      sq: 'Avokatë për familje, punë, biznes dhe drejtësi penale',
      en: 'Lawyers for family, labour, corporate and criminal law',
      de: 'Anwälte für Familie, Arbeit, Firma und Strafrecht',
    },
    requiresLicense: true,
    professions: [
      { name: { sq: 'Avokat për familje', en: 'Family lawyer', de: 'Familienanwalt' }, query: 'familj', requiresLicense: true },
      { name: { sq: 'Avokat për punë', en: 'Employment lawyer', de: 'Arbeitsrecht-Anwalt' }, query: 'pune', requiresLicense: true },
      { name: { sq: 'Avokat për kompani & biznes', en: 'Corporate lawyer', de: 'Wirtschaftsanwalt' }, query: 'biznes', requiresLicense: true },
      { name: { sq: 'Avokat për prona', en: 'Real estate lawyer', de: 'Immobilienanwalt' }, query: 'pron', requiresLicense: true },
      { name: { sq: 'Avokat penal', en: 'Criminal defence lawyer', de: 'Strafverteidiger' }, query: 'penal', requiresLicense: true },
      { name: { sq: 'Këshillim për migrim & viza', en: 'Migration lawyer', de: 'Migrationsrecht' }, query: 'migrim', requiresLicense: true },
    ],
  },
  {
    id: 'notary',
    categorySlug: 'legal-services',
    title: { sq: 'Noterë', en: 'Notaries', de: 'Notare' },
    examples: {
      sq: 'Vërtetime, kontrata shitblerjeje, trashëgimi, prokura',
      en: 'Certification, purchase contracts, inheritance, powers of attorney',
      de: 'Beglaubigungen, Kaufverträge, Erbschaft, Vollmachten',
    },
    requiresLicense: true,
    professions: [
      { name: { sq: 'Noter publik', en: 'Public notary', de: 'Notar' }, query: 'noter', requiresLicense: true },
      { name: { sq: 'Kontrata & vërtetime', en: 'Contract certification', de: 'Vertragsbeglaubigung' }, query: 'kontrat', requiresLicense: true },
      { name: { sq: 'Trashëgimi & testamente', en: 'Inheritance & wills', de: 'Erbschaft & Testament' }, query: 'trashegim', requiresLicense: true },
      { name: { sq: 'Prokura për diasporën', en: 'Powers of attorney', de: 'Vollmachten' }, query: 'prokur', requiresLicense: true },
    ],
  },
  {
    id: 'tax',
    categorySlug: 'accounting-and-business',
    title: { sq: 'Tatime & Kontabilitet', en: 'Tax & accounting', de: 'Steuern & Buchhaltung' },
    examples: {
      sq: 'Këshilltarë tatimorë, kontabilistë, paga, pasqyra vjetore',
      en: 'Tax advisors, accountants, payroll, annual statements',
      de: 'Steuerberater, Buchhalter, Lohnabrechnung',
    },
    requiresLicense: true,
    professions: [
      { name: { sq: 'Këshilltar tatimor', en: 'Tax advisor', de: 'Steuerberater' }, query: 'tatim', requiresLicense: true },
      { name: { sq: 'Kontabilist i certifikuar', en: 'Certified accountant', de: 'Buchhalter' }, query: 'kontabil', requiresLicense: true },
      { name: { sq: 'Llogaritja e pagave', en: 'Payroll specialist', de: 'Lohnabrechnung' }, query: 'paga', requiresLicense: false },
      { name: { sq: 'Pasqyrat vjetore', en: 'Annual financial statements', de: 'Jahresabschluss' }, query: 'pasqyr', requiresLicense: true },
    ],
  },
  {
    id: 'finance',
    categorySlug: 'finance-and-insurance',
    title: { sq: 'Financa & Sigurime', en: 'Finance & pensions', de: 'Finanzen & Vorsorge' },
    examples: {
      sq: 'Këshilltarë financiarë, kredi, sigurime, kursime pensionale',
      en: 'Financial advisors, loans, insurance, retirement planning',
      de: 'Finanzberater, Kredite, Versicherung, Altersvorsorge',
    },
    requiresLicense: true,
    professions: [
      { name: { sq: 'Këshilltar financiar', en: 'Financial advisor', de: 'Finanzberater' }, query: 'financ', requiresLicense: false },
      { name: { sq: 'Këshillim për kredi', en: 'Loan & mortgage advisor', de: 'Kreditberatung' }, query: 'kredi', requiresLicense: false },
      { name: { sq: 'Sigurime', en: 'Insurance advisor', de: 'Versicherungsberater' }, query: 'sigurim', requiresLicense: true },
    ],
  },
  {
    id: 'formation',
    categorySlug: 'accounting-and-business',
    title: { sq: 'Themelim biznesi', en: 'Business formation', de: 'Gründung' },
    examples: {
      sq: 'Këshilltarë për themelim, forma ligjore, regjistrim në ARBK',
      en: 'Formation consultants, legal form, ARBK registration, funding',
      de: 'Gründungsberater, Rechtsform, Anmeldung, Förderung',
    },
    requiresLicense: false,
    professions: [
      { name: { sq: 'Këshilltar për hapje biznesi', en: 'Business formation consultant', de: 'Gründungsberater' }, query: 'biznes', requiresLicense: false },
      { name: { sq: 'Regjistrim i SH.P.K. në ARBK', en: 'SH.P.K. registration advisor', de: 'SH.P.K.-Anmeldung' }, query: 'ARBK', requiresLicense: false },
    ],
  },
  {
    id: 'management',
    categorySlug: 'career-development',
    title: { sq: 'Këshillim biznesi & menaxhmenti', en: 'Management consulting', de: 'Unternehmensberatung' },
    examples: {
      sq: 'Strategji, organizim, shitje, digjitalizim',
      en: 'Strategy, organisation, sales, digitalisation',
      de: 'Strategie, Organisation, Vertrieb, Digitalisierung',
    },
    requiresLicense: false,
    professions: [
      { name: { sq: 'Këshilltar strategjik biznesi', en: 'Management consultant', de: 'Unternehmensberater' }, query: 'strategj', requiresLicense: false },
      { name: { sq: 'Këshilltar karriere & HR', en: 'Career & HR advisor', de: 'Karriereberater' }, query: 'karrier', requiresLicense: false },
      { name: { sq: 'Këshilltar për digjitalizim & IT', en: 'IT & digitalisation advisor', de: 'Digitalisierungsberater' }, query: 'IT', requiresLicense: false },
    ],
  },
  {
    id: 'health',
    categorySlug: 'fitness-and-wellness',
    title: { sq: 'Shëndet & Ushqyerje', en: 'Health & nutrition', de: 'Gesundheit & Ernährung' },
    examples: {
      sq: 'Nutricionistë, trajnerë fitnesi dhe shëndeti',
      en: 'Nutritionists, fitness and health coaches',
      de: 'Ernährungsberater, Fitness- und Gesundheitscoaches',
    },
    requiresLicense: false,
    professions: [
      { name: { sq: 'Nutricionist / dietolog', en: 'Nutritionist', de: 'Ernährungsberater' }, query: 'ushqim', requiresLicense: false },
      { name: { sq: 'Trajner fitnesi & mirëqenieje', en: 'Fitness & wellness coach', de: 'Fitness- & Gesundheitscoach' }, query: 'fitnes', requiresLicense: false },
    ],
  },
  {
    id: 'more',
    categorySlug: 'other-services',
    title: { sq: 'Profesione të tjera', en: 'More professions', de: 'Weitere Berufe' },
    examples: {
      sq: 'Arsim, përkthime gjyqësore, pasuri të paluajtshme, arkitekturë',
      en: 'Education, certified translations, real estate, architecture',
      de: 'Bildung, Übersetzungen, Immobilien, Architektur',
    },
    requiresLicense: false,
    professions: [
      { name: { sq: 'Përkthyes i certifikuar', en: 'Certified translator', de: 'Beeidigter Übersetzer' }, query: 'perkthim', requiresLicense: true },
      { name: { sq: 'Këshilltar për patundshmëri', en: 'Real estate advisor', de: 'Immobilienberater' }, query: 'prona', requiresLicense: false },
      { name: { sq: 'Arkitekt & inxhinier', en: 'Architect & engineer', de: 'Architekt & Ingenieur' }, query: 'arkitekt', requiresLicense: true },
      { name: { sq: 'Këshilltar arsimor', en: 'Education advisor', de: 'Bildungsberater' }, query: 'arsim', requiresLicense: false },
    ],
  },
]
