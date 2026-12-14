import { createHash } from 'node:crypto'
import { z } from 'zod'
import { citySlug, kosovoLocations } from '../data/kosovoLocations'
import { LawyerDirectoryEntry } from '../models/LawyerDirectoryEntry'
import { Types, type PipelineStage } from 'mongoose'
import { Category } from '../models/Category'
import { City } from '../models/City'
import { Country } from '../models/Country'
import { DEFAULT_PORTAL } from './domainService'
import { marketplaceFilters } from './marketplaceFilters'

export function directorySearchKey(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

const cities = new Map<string, string>(kosovoLocations.cities.map(([name, en]) => [name, citySlug(en)]))
const textOrNull = z.string().trim().min(1).max(500).nullable()
const rowSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  firstName: textOrNull,
  lastName: textOrNull,
  profession: z.literal('lawyer'),
  region: z.enum(['Prishtinë', 'Prizren', 'Pejë', 'Gjakovë', 'Gjilan', 'Ferizaj', 'Mitrovicë']),
  municipality: z.string().refine(value => cities.has(value)),
  sourceCity: textOrNull,
  officeAddress: textOrNull,
  professionalPhones: z.array(z.string().regex(/^\+[1-9]\d{7,14}$/u)),
  professionalEmails: z.array(z.string().min(3).max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u)),
  licenseNumber: textOrNull,
  registrationStatus: textOrNull,
  sourceIdentifier: textOrNull,
  sourceUrl: z.url().refine(value => {
    const url = new URL(value)
    return url.origin === 'https://www.oak-ks.org' && url.pathname === '/avokatet' &&
      !url.username && !url.password && !url.hash && !url.searchParams.get('avokatet')
  }),
  collectedAt: z.iso.datetime(),
})

type Entry = Omit<z.infer<typeof rowSchema>, 'collectedAt'> & {
  _id: string
  source: 'oak'
  citySlug: string
  nameKey: string
  searchText: string
  collectedAt: Date
}

function detailsKey({ collectedAt, sourceUrl, ...details }: Entry) {
  return JSON.stringify(details)
}

export function prepareDirectoryImport(input: unknown) {
  if (!Array.isArray(input) || input.length === 0) throw new Error('Expected a nonempty lawyer export')
  const entries = new Map<string, Entry>()
  for (const [index, raw] of input.entries()) {
    const result = rowSchema.safeParse(raw)
    if (!result.success) {
      throw new Error(`Invalid export row ${index + 1}: ${result.error.issues.map(issue => issue.path.join('.')).join(', ')}`)
    }
    const row = result.data
    const slug = cities.get(row.municipality)!
    const nameKey = directorySearchKey(row.fullName)
    if (!nameKey) throw new Error(`Invalid name at export row ${index + 1}`)
    const identity = row.sourceIdentifier ? ['source', row.sourceIdentifier] :
      row.licenseNumber ? ['license', row.licenseNumber] : ['directory', nameKey, row.region, slug]
    const _id = `oak-${createHash('sha256').update(JSON.stringify(identity)).digest('hex')}`
    const entry: Entry = {
      ...row, _id, nameKey, citySlug: slug, collectedAt: new Date(row.collectedAt), source: 'oak',
      searchText: directorySearchKey([row.fullName, row.region, row.municipality, slug].join(' ')),
    }
    const previous = entries.get(_id)
    if (previous && detailsKey(previous) !== detailsKey(entry)) {
      throw new Error(`Conflicting directory identity at export row ${index + 1}`)
    }
    if (!previous || previous.collectedAt < entry.collectedAt) entries.set(_id, entry)
  }
  return { entries: [...entries.values()], duplicateRows: input.length - entries.size }
}

const DIRECTORY_SOURCES = ['oak', 'arbk'] as const
const regions = ['Prishtinë', 'Prizren', 'Pejë', 'Gjakovë', 'Gjilan', 'Ferizaj', 'Mitrovicë'] as const
const arbkRowSchema = z.object({
  profession: z.enum(['lawyer', 'notary', 'law_firm']),
  fullName: z.string().trim().min(1).max(200),
  legalName: z.string().trim().min(1).max(300),
  legalForm: textOrNull,
  nui: z.string().regex(/^\d{6,12}$/u),
  region: z.enum(regions),
  municipality: z.string().refine(value => cities.has(value)),
  sourceCity: textOrNull,
  officeAddress: textOrNull,
  professionalPhones: z.array(z.string().regex(/^\+[1-9]\d{7,14}$/u)),
  professionalEmails: z.array(z.string().min(3).max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u)),
  registrationStatus: textOrNull,
  registeredAt: textOrNull,
  sourceUrl: z.url().refine(value => {
    const url = new URL(value)
    return url.origin === 'https://arbk.org' && url.pathname.startsWith('/biz/') && !url.username && !url.password
  }),
  collectedAt: z.iso.datetime(),
})

export type ArbkEntry = Omit<z.infer<typeof arbkRowSchema>, 'collectedAt'> & {
  _id: string
  source: 'arbk'
  citySlug: string
  nameKey: string
  searchText: string
  collectedAt: Date
}

/** ARBK business-register rows (lawyers, notaries, law firms). One record per NUI; repeated NUIs collapse. */
export function prepareArbkImport(input: unknown) {
  if (!Array.isArray(input) || input.length === 0) throw new Error('Expected a nonempty ARBK export')
  const entries = new Map<string, ArbkEntry>()
  for (const [index, raw] of input.entries()) {
    const result = arbkRowSchema.safeParse(raw)
    if (!result.success) {
      throw new Error(`Invalid ARBK row ${index + 1}: ${result.error.issues.map(issue => issue.path.join('.')).join(', ')}`)
    }
    const row = result.data
    const slug = cities.get(row.municipality)!
    const nameKey = directorySearchKey(row.fullName)
    if (!nameKey) throw new Error(`Invalid name at ARBK row ${index + 1}`)
    const _id = `arbk-${createHash('sha256').update(JSON.stringify(['nui', row.nui])).digest('hex')}`
    const professionWords = { lawyer: 'avokat lawyer', notary: 'noter notary', law_firm: 'zyre ligjore law firm' }[row.profession]
    entries.set(_id, {
      ...row, _id, nameKey, citySlug: slug, collectedAt: new Date(row.collectedAt), source: 'arbk',
      searchText: directorySearchKey([row.fullName, row.legalName, professionWords, row.region, row.municipality, slug].join(' ')),
    })
  }
  return { entries: [...entries.values()], duplicateRows: input.length - entries.size }
}

export type DirectoryProfession = 'lawyer' | 'notary' | 'law_firm'

export type DirectoryExpertCard = Pick<Entry, 'fullName' | 'municipality' | 'region' | 'sourceUrl' |
  'licenseNumber' | 'registrationStatus'> & Partial<Pick<Entry, 'officeAddress' | 'professionalPhones' | 'professionalEmails'>> &
  { kind: 'directory'; id: string; profession: DirectoryProfession; source: 'oak' | 'arbk'; legalName?: string | null }

export async function lawyerDirectoryUnion(query: Record<string, unknown>): Promise<PipelineStage.UnionWith | null> {
  if (query.includeDirectory !== 'true' || process.env.LAWYER_DIRECTORY_PUBLIC !== 'true') return null
  const filters = marketplaceFilters(query)
  if (filters.subcategoryId !== 'all' || filters.delivery !== 'all' || filters.language !== 'all' ||
      filters.minRating || filters.verification === 'verified' || query.serviceId) return null

  const legalCategories = ['law', 'legal-services']
  const categoryId = filters.categoryId
  if (categoryId !== 'all' && !legalCategories.includes(categoryId)) {
    if (!Types.ObjectId.isValid(categoryId) || !await Category.exists({
      _id: categoryId, portal: DEFAULT_PORTAL, status: 'active',
      $or: [{ stableId: { $in: legalCategories } }, { slug: { $in: legalCategories } }],
    })) return null
  }

  const match: Record<string, unknown> = { source: { $in: [...DIRECTORY_SOURCES] } }
  if (query.cityId !== undefined) {
    if (typeof query.cityId !== 'string' || !Types.ObjectId.isValid(query.cityId)) return null
    const country = await Country.findOne({ slug: 'kosovo', isActive: true }).select('_id').lean()
    if (!country) return null
    const city = await City.findOne({ _id: query.cityId, countryId: country._id, isActive: true }).select('slug').lean()
    if (!city) return null
    match.citySlug = city.slug
  }
  const rawQuery = filters.query.trim()
  const normalized = directorySearchKey(rawQuery)
  if (rawQuery && !normalized) return null
  const terms = normalized.split(' ').filter(Boolean)
  const professionTerms = new Set(['lawyer', 'lawyers', 'attorney', 'attorneys', 'legal', 'law',
    'avokat', 'avokate', 'avokatet', 'juridik', 'juridike', 'anwalt', 'anwalte', 'rechtsanwalt', 'rechtsanwalte', 'recht'])
  const notaryTerms = new Set(['noter', 'noteri', 'noteret', 'notar', 'notare', 'notary', 'notaries'])
  const searchTerms = terms.filter(term => !professionTerms.has(term) && !notaryTerms.has(term))
  // The experts filter (profession=lawyer|notary) never hides law firms, which belong to the companies tab.
  const profession = query.profession === 'lawyer' || query.profession === 'notary' ? query.profession : undefined
  if (terms.some(term => notaryTerms.has(term))) match.profession = 'notary'
  else if (profession) match.profession = { $in: [profession, 'law_firm'] }
  if (searchTerms.length) match.$and = searchTerms.map(term => ({ searchText: { $regex: term } }))

  const contacts = process.env.LAWYER_DIRECTORY_PUBLIC_CONTACTS === 'true' ? {
    officeAddress: '$officeAddress', professionalPhones: '$professionalPhones', professionalEmails: '$professionalEmails',
  } : {}
  return { $unionWith: { coll: LawyerDirectoryEntry.collection.name, pipeline: [
    { $match: match },
    { $project: {
      providerType: { $cond: [{ $eq: ['$profession', 'law_firm'] }, 'business', 'individual'] },
      updatedAt: '$collectedAt',
      directorySortName: '$nameKey',
      // Read by the city counts for the experts map; the listing's own projection drops it.
      directoryCitySlug: '$citySlug',
      relevance: terms.length ? { $switch: { branches: [
        { case: { $eq: ['$nameKey', normalized] }, then: 3 },
        { case: { $regexMatch: { input: '$nameKey', regex: normalized } }, then: 2 },
      ], default: 1 } } : { $literal: 0 },
      directory: {
        kind: { $literal: 'directory' }, id: '$_id', fullName: '$fullName', municipality: '$municipality',
        profession: '$profession', source: '$source', legalName: { $ifNull: ['$legalName', null] },
        region: '$region', sourceUrl: '$sourceUrl', ...contacts,
        licenseNumber: '$licenseNumber', registrationStatus: '$registrationStatus',
      },
    } },
  ] } }
}

export type DirectoryLawyerProfile = DirectoryExpertCard & { collectedAt: string; nui?: string | null; legalForm?: string | null }

/**
 * One public directory lawyer for the profile page, or null when the directory is not public or the id is unknown.
 * Contact fields follow the same LAWYER_DIRECTORY_PUBLIC_CONTACTS switch as the marketplace cards.
 */
export async function getDirectoryLawyer(id: string): Promise<DirectoryLawyerProfile | null> {
  if (process.env.LAWYER_DIRECTORY_PUBLIC !== 'true' || !/^(?:oak|arbk)-[a-f0-9]{64}$/u.test(id)) return null
  const entry = await LawyerDirectoryEntry.findOne({ _id: id, source: id.startsWith('oak-') ? 'oak' : 'arbk' }).lean()
  if (!entry) return null
  const contacts = process.env.LAWYER_DIRECTORY_PUBLIC_CONTACTS === 'true' ? {
    officeAddress: entry.officeAddress ?? null,
    professionalPhones: entry.professionalPhones ?? [],
    professionalEmails: entry.professionalEmails ?? [],
  } : {}
  return {
    kind: 'directory',
    id: entry._id,
    profession: entry.profession as DirectoryProfession,
    source: entry.source as 'oak' | 'arbk',
    legalName: entry.legalName ?? null,
    legalForm: entry.legalForm ?? null,
    nui: entry.nui ?? null,
    fullName: entry.fullName,
    municipality: entry.municipality,
    region: entry.region as DirectoryLawyerProfile['region'],
    sourceUrl: entry.sourceUrl,
    licenseNumber: entry.licenseNumber ?? null,
    registrationStatus: entry.registrationStatus ?? null,
    ...contacts,
    collectedAt: new Date(entry.collectedAt).toISOString(),
  }
}
