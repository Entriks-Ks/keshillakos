import type { PipelineStage } from 'mongoose'
import { City } from '../models/City'
import { Country } from '../models/Country'
import { ProviderProfile } from '../models/ProviderProfile'
import { lawyerDirectoryUnion } from './lawyerDirectoryService'
import { providerDirectoryPipeline } from './marketplaceQuery'

export type CityCount = { id: string; slug: string; name: { sq: string; en: string }; count: number }
export type CityCountsResult = { total: number; cities: CityCount[] }

const TTL_MS = 60_000
const MAX_ENTRIES = 200
const cache = new Map<string, { at: number; value: CityCountsResult }>()

/** Filters that change the counts. City, paging and sort are left out on purpose: the map shows every city at once. */
const SCOPED_KEYS = ['tab', 'q', 'categoryId', 'subcategoryId', 'delivery', 'language', 'minRating', 'verification', 'profession', 'includeDirectory'] as const

/**
 * How many experts (or companies) of the marketplace directory serve each active Kosovo city, with the same filters as
 * the listing. Registered profiles count once per city in their service area, which is what the listing's city filter
 * matches; public directory lawyers count in their registered city. Cached briefly because it scans the whole directory.
 */
export async function marketplaceCityCounts(query: Record<string, unknown>): Promise<CityCountsResult> {
  const scoped: Record<string, unknown> = {}
  for (const key of SCOPED_KEYS) if (typeof query[key] === 'string' && query[key] !== '') scoped[key] = query[key]
  const type = scoped.tab === 'companies' ? 'business' : 'individual'
  const cacheKey = JSON.stringify(scoped)
  const hit = cache.get(cacheKey)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value

  const registered = scoped.profession === 'notary'
    ? [...providerDirectoryPipeline(scoped, false), { $match: { providerType: 'business' } }]
    : providerDirectoryPipeline(scoped, false)
  const directory = await lawyerDirectoryUnion(scoped)
  const pipeline: PipelineStage[] = [
    ...registered,
    ...(directory ? [directory] : []),
    { $match: { providerType: type } },
    { $facet: {
      registered: [
        { $match: { directory: { $exists: false } } },
        { $project: { cityIds: { $setUnion: [{ $ifNull: ['$serviceAreaCityIds', []] }] } } },
        { $unwind: '$cityIds' },
        { $group: { _id: '$cityIds', count: { $sum: 1 } } },
      ],
      directory: [
        { $match: { directory: { $exists: true } } },
        { $group: { _id: '$directoryCitySlug', count: { $sum: 1 } } },
      ],
      total: [{ $count: 'n' }],
    } },
  ]

  const [[counts], country] = await Promise.all([
    ProviderProfile.aggregate<{
      registered: { _id: unknown; count: number }[]
      directory: { _id: unknown; count: number }[]
      total: { n: number }[]
    }>(pipeline),
    Country.findOne({ slug: 'kosovo', isActive: true }).select('_id').lean(),
  ])
  const cities = country
    ? await City.find({ countryId: country._id, isActive: true }).sort({ order: 1 }).select('name slug').lean()
    : []

  const byId = new Map((counts?.registered ?? []).map((row) => [String(row._id), row.count]))
  const bySlug = new Map((counts?.directory ?? []).map((row) => [String(row._id), row.count]))
  const value: CityCountsResult = {
    total: counts?.total[0]?.n ?? 0,
    cities: cities.map((city) => ({
      id: String(city._id),
      slug: city.slug,
      name: { sq: city.name.sq, en: city.name.en },
      count: (byId.get(String(city._id)) ?? 0) + (bySlug.get(city.slug) ?? 0),
    })),
  }

  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string)
  cache.set(cacheKey, { at: Date.now(), value })
  return value
}
