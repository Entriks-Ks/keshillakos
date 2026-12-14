import { pagedItems, type PaginationMeta } from './pagination'
import api from './auth'
import { normalizeMarketplaceProviders } from '../utils/marketplaceProvider'
import { photoFormData, postPhotoUpload, validateImageFile, MAX_IMAGE_BYTES } from './media'
import type { SavedLocationIds } from './locations'
import type { SocialLinks } from './socialLinks'

export type MonthYear = {
  month: number
  year: number
}

export type WorkExperienceEntry = {
  position: string
  organization: string
  from: MonthYear
  to?: MonthYear
  current: boolean
  description?: string
}

export type EducationEntry = {
  institution: string
  degree: string
  fieldOfStudy: string
  from: MonthYear
  to?: MonthYear
  current: boolean
}

export type CertificationEntry = {
  name: string
  issuer: string
  year: number
  credentialUrl?: string
}

export type ManagedProviderProfile = {
  _id: string
  id?: string
  providerType: 'individual' | 'business'
  publicProfile: {
    displayName: string
    title?: string
    description?: string
    shortDescription?: string
    photoUrl?: string
    coverUrl?: string
    publicEmail?: string
    publicPhone?: string
  }
  categories: string[]
  subcategoryIds?: string[]
  languages?: string[]
  yearsOfExperience?: number
  experience?: string
  specializations?: string[]
  socialLinks?: SocialLinks
  workExperience?: WorkExperienceEntry[]
  education?: EducationEntry[]
  certifications?: CertificationEntry[]
  location?: SavedLocationIds
  serviceAreaCityIds?: string[]
  modes?: Array<'online' | 'on_site'>
  verification?: {
    identity: string
    business: string
    qualification: string
  }
  qualificationClaims?: Array<{ categoryId: string; referenceNumber?: string; status?: string }>
}

export type ProviderProfileUpdatePayload = {
  categories?: string[]
  subcategoryIds?: string[]
  languages?: string[]
  yearsOfExperience?: number | null
  experience?: string
  specializations?: string[]
  socialLinks?: SocialLinks | null
  workExperience?: WorkExperienceEntry[]
  education?: EducationEntry[]
  certifications?: CertificationEntry[]
  location?: SavedLocationIds | null
  serviceAreaCityIds?: string[]
  modes?: Array<'online' | 'on_site'>
  publicProfile?: {
    displayName?: string
    title?: string
    description?: string
    shortDescription?: string
    photoUrl?: string
  }
  qualificationClaims?: Array<{ categoryId: string; referenceNumber?: string; status?: 'unverified' | 'verified' | 'rejected' }>
}

const currentYear = new Date().getFullYear()

export function emptyMonthYear(year = currentYear): MonthYear {
  return { month: 1, year }
}

export function emptyWorkExperience(): WorkExperienceEntry {
  return {
    position: '',
    organization: '',
    from: emptyMonthYear(),
    to: emptyMonthYear(),
    current: false,
    description: '',
  }
}

export function emptyEducation(): EducationEntry {
  return {
    institution: '',
    degree: '',
    fieldOfStudy: '',
    from: emptyMonthYear(),
    to: emptyMonthYear(),
    current: false,
  }
}

export function emptyCertification(): CertificationEntry {
  return {
    name: '',
    issuer: '',
    year: new Date().getFullYear(),
    credentialUrl: '',
  }
}

export type MarketplaceFeaturedExpert = {
  uid: string
  name: string
  title?: string
  photoUrl?: string
}

export type MarketplaceProvider = {
  id: string
  uid: string
  providerType: 'individual' | 'business'
  businessId?: string
  name: string
  title?: string
  photoUrl?: string
  description?: string
  location?: string
  languages: string[]
  modes: Array<'online' | 'on_site'>
  categories: string[]
  categoryLabels: string[]
  subcategoryIds: string[]
  specializations: string[]
  yearsOfExperience?: number
  experience?: string
  verification?: {
    identity?: string
    business?: string
    qualification?: string
  }
  ratingAverage: number
  ratingCount: number
  expertCount?: number
  serviceCount: number
  /** Cheapest published service price in EUR (from the backend card). */
  priceFrom?: number
  /** ISO time of the next open appointment slot. */
  nextSlotAt?: string
  publicPhone?: string
  publicEmail?: string
  website?: string
  companyName?: string
  featuredExpert?: MarketplaceFeaturedExpert
  updatedAt?: string
  createdAt?: string
}

export type DirectoryProfession = 'lawyer' | 'notary' | 'law_firm'

export type DirectoryExpert = {
  kind: 'directory'
  id: string
  /** Older API responses (OAK only) omit these: treat them as an OAK lawyer. */
  profession?: DirectoryProfession
  source?: 'oak' | 'arbk'
  legalName?: string | null
  fullName: string
  municipality: string
  region: string
  officeAddress?: string | null
  professionalPhones?: string[]
  professionalEmails?: string[]
  licenseNumber?: string | null
  registrationStatus?: string | null
  sourceUrl: string
}

export type DirectoryLawyerProfile = DirectoryExpert & { collectedAt: string; nui?: string | null; legalForm?: string | null }

/** One lawyer listed from the OAK register (not a registered provider). */
export async function fetchDirectoryLawyer(id: string, signal?: AbortSignal) {
  const { data } = await api.get<{ lawyer: DirectoryLawyerProfile }>(`/api/lawyer-directory/${encodeURIComponent(id)}`, { signal })
  return data.lawyer
}

export type ExpertResult = DirectoryExpert | { kind: 'registered'; id: string }

export async function fetchMarketplaceProviders(params: { cityId?: string; page?: number; limit?: number; tab?: string; q?: string; categoryId?: string; subcategoryId?: string; delivery?: string; language?: string; minRating?: string; verification?: string; profession?: string; sort?: string; countsOnly?: boolean; includeDirectory?: boolean } = {}, signal?: AbortSignal) {
  const { data } = await api.get<{
    providers?: unknown
    expertOrder?: ExpertResult[]
    pagination: PaginationMeta
    counts: { experts: number; companies: number }
  }>('/api/providers', { params, signal })
  return Object.assign(pagedItems(normalizeMarketplaceProviders(data?.providers), data.pagination), {
    counts: data.counts, expertOrder: data.expertOrder,
  })
}

export type MarketplaceCityCount = { id: string; slug: string; name: { sq: string; en: string }; count: number }

/** Experts (or companies) per active Kosovo city, with the same filters as the listing but every city at once. */
export async function fetchMarketplaceCityCounts(params: { tab?: string; q?: string; categoryId?: string; subcategoryId?: string; delivery?: string; language?: string; minRating?: string; verification?: string; profession?: string; includeDirectory?: boolean } = {}, signal?: AbortSignal) {
  const { data } = await api.get<{ total: number; cities: MarketplaceCityCount[] }>('/api/providers/city-counts', { params, signal })
  return { total: data?.total ?? 0, cities: Array.isArray(data?.cities) ? data.cities : [] }
}

export async function fetchMyProviderProfiles(signal?: AbortSignal) {
  const { data } = await api.get<{ providers: ManagedProviderProfile[] }>('/api/providers/mine', { signal })
  return data.providers
}

export async function updateProviderLocations(id: string, values: { location: SavedLocationIds | null; serviceAreaCityIds: string[] }) {
  const { data } = await api.patch<{ provider: ManagedProviderProfile }>(`/api/providers/${encodeURIComponent(id)}`, values)
  return data.provider
}

export async function updateMyProviderProfile(id: string, values: ProviderProfileUpdatePayload) {
  const { data } = await api.patch<{ provider: ManagedProviderProfile }>(`/api/providers/${encodeURIComponent(id)}`, values)
  return data.provider
}

export async function uploadProviderPhoto(id: string, file: File) {
  const data = await postPhotoUpload<{ provider: ManagedProviderProfile }>(
    api,
    `/api/providers/${encodeURIComponent(id)}/photo`,
    file,
  )
  return data.provider
}

/** Removes the custom cover; the profile shows its default cover again. */
export async function removeProviderCover(id: string) {
  const { data } = await api.delete<{ provider: ManagedProviderProfile }>(`/api/providers/${encodeURIComponent(id)}/cover`)
  return data.provider
}

export async function uploadProviderCover(id: string, file: File) {
  const data = await postPhotoUpload<{ provider: ManagedProviderProfile }>(
    api,
    `/api/providers/${encodeURIComponent(id)}/cover`,
    file,
  )
  return data.provider
}

// Re-export for callers that validate images before provider photo upload.
export { validateImageFile, MAX_IMAGE_BYTES, photoFormData }
