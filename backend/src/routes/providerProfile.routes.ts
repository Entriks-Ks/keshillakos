import { languageSkillsInput, workExperienceInput } from '../models/profileDetails'
import { isPro } from '../services/planService'
import { PLAN_LIMITS } from '../plans/catalog'
import { paginationInput, validatePagination } from '../services/pagination'
import { Router } from 'express'
import { Types } from 'mongoose'
import { z } from 'zod'
import { requireAuth, requireRole } from '../middleware/auth'
import { marketplaceCityCounts } from '../services/marketplaceCityCounts'
import type { Location } from '../models/location'
import {
  deleteUpload,
  imageUpload,
  storeUploadedFile,
  withImageUpload,
  ownUploadPath,
  uploadFolder,
} from '../services/mediaService'
import {
  createProviderProfile,
  listMarketplaceProviderPage,
  listMyProviderProfiles,
  moderateProviderProfile,
  toPublicProvider,
  updateProviderCover,
  removeProviderCover,
  updateProviderPhoto,
  updateProviderProfile,
} from '../services/providerProfileService'

const router = Router()
router.use(validatePagination)
const locationInput = z.object({
  countryId: z.string().refine(Types.ObjectId.isValid, 'Invalid country ID'),
  cityId: z.string().refine(Types.ObjectId.isValid, 'Invalid city ID'),
})
const areaInput = z.array(z.string().refine(Types.ObjectId.isValid, 'Invalid city ID')).max(200)

const monthYearInput = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(1950).max(2100),
})

const educationInput = z.array(z.object({
  institution: z.string().trim().min(1).max(160),
  degree: z.string().trim().min(1).max(160),
  fieldOfStudy: z.string().trim().min(1).max(160),
  from: monthYearInput,
  to: monthYearInput.optional(),
  current: z.boolean().optional(),
})).max(20)

const certificationsInput = z.array(z.object({
  name: z.string().trim().min(1).max(160),
  issuer: z.string().trim().min(1).max(160),
  year: z.number().int().min(1950).max(2100),
  credentialUrl: z.string().trim().max(500).optional(),
})).max(30)

router.get('/', async (req, res) => {
  try {
    if (req.query.cityId !== undefined && (typeof req.query.cityId !== 'string' || !Types.ObjectId.isValid(req.query.cityId))) return res.status(400).json({ message: 'City ID i pavlefshëm' })
    return res.json(await listMarketplaceProviderPage(req.query, paginationInput(req.query)))
  }
  catch (err) { return res.status(500).json({ message: err instanceof Error ? err.message : 'Profilet nuk u ngarkuan' }) }
})

// GET /api/providers/city-counts - experts (or companies) per Kosovo city for the 3D map, with the listing's filters
router.get('/city-counts', async (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60')
    return res.json(await marketplaceCityCounts(req.query))
  }
  catch (err) { return res.status(500).json({ message: err instanceof Error ? err.message : 'Numrat sipas qyteteve nuk u ngarkuan' }) }
})

router.get('/mine', requireAuth, requireRole('provider', 'company', 'admin'), async (req, res) => {
  try {
    const profiles = await listMyProviderProfiles(req.user!.uid)
    return res.json({ providers: await Promise.all(profiles.map(async profile => {
      const pro = await isPro(req.user!.uid, profile.providerType === 'business' ? 'company' : 'provider')
      return { ...toPublicProvider(profile), editLimits: { description: pro ? PLAN_LIMITS.proBio : PLAN_LIMITS.basicBio, career: pro } }
    })) })
  }
  catch (err) { return res.status(400).json({ message: err instanceof Error ? err.message : 'Profilet nuk u ngarkuan' }) }
})

router.post('/', requireAuth, requireRole('provider', 'company', 'admin'), async (req, res) => {
  try {
    const body = req.body as {
      providerType?: 'individual' | 'business'; businessId?: string; categories?: string[]
      languages?: string[]; locations?: Location[]; serviceAreas?: Location[]
      modes?: Array<'online' | 'on_site'>
      publicProfile?: { displayName?: string; title?: string; shortDescription?: string; description?: string; photoUrl?: string; publicEmail?: string; publicPhone?: string }
    }
    if (!['individual', 'business'].includes(body.providerType || '') || !Array.isArray(body.categories) || !body.publicProfile?.displayName?.trim()) {
      return res.status(400).json({ message: 'Lloji, emri dhe kategoritë janë të detyrueshme' })
    }
    const locationFields = z.object({ location: locationInput.optional(), serviceAreaCityIds: areaInput.optional() }).parse(body)
    // Only known text fields; a photo must be one of this account's own uploads, and covers only arrive through
    // the cover upload. (Copying the whole object let a caller set any photo or cover URL.)
    const sent = body.publicProfile
    const photoUrl = ownUploadPath(sent.photoUrl, [
      uploadFolder('profiles', req.user!.uid),
      ...(body.businessId ? [uploadFolder('companies', body.businessId)] : []),
    ])
    const provider = await createProviderProfile({
      ownerUid: req.user!.uid,
      providerType: body.providerType!,
      businessId: body.businessId,
      categories: body.categories,
      languages: body.languages,
      locations: body.locations,
      serviceAreas: body.serviceAreas,
      ...locationFields,
      modes: body.modes,
      publicProfile: {
        displayName: sent.displayName ?? '', // checked non-empty above
        title: sent.title,
        shortDescription: sent.shortDescription,
        description: sent.description,
        publicEmail: sent.publicEmail,
        publicPhone: sent.publicPhone,
        photoUrl: photoUrl || undefined,
      },
    })
    return res.status(201).json({ provider: toPublicProvider(provider) })
  } catch (err) { return res.status(400).json({ message: err instanceof Error ? err.message : 'Profili nuk u krijua' }) }
})

router.patch('/:id', requireAuth, requireRole('provider', 'company', 'admin'), async (req, res) => {
  try {
    const body = z.object({
      categories: z.array(z.string()).optional(),
      subcategoryIds: z.array(z.string()).optional(),
      languages: z.array(z.string()).optional(),
      languageSkills: languageSkillsInput.optional(),
      locations: z.array(z.any()).optional(),
      serviceAreas: z.array(z.any()).optional(),
      modes: z.array(z.enum(['online', 'on_site'])).optional(),
      experience: z.string().optional(),
      yearsOfExperience: z.number().int().min(0).max(60).nullable().optional(),
      specializations: z.array(z.string()).optional(),
      socialLinks: z.record(z.string(), z.string().optional()).nullable().optional(),
      publicProfile: z.object({
        displayName: z.string().optional(),
        title: z.string().optional(),
        shortDescription: z.string().optional(),
        description: z.string().optional(),
        photoUrl: z.string().optional(),
        publicEmail: z.string().optional(),
        publicPhone: z.string().optional(),
      }).optional(),
      qualificationClaims: z.array(z.object({
        categoryId: z.string(),
        referenceNumber: z.string().optional(),
        status: z.enum(['unverified', 'verified', 'rejected']).optional(),
      })).optional(),
      workExperience: workExperienceInput.optional(),
      education: educationInput.optional(),
      certifications: certificationsInput.optional(),
      location: locationInput.nullable().optional(),
      serviceAreaCityIds: areaInput.optional(),
    }).parse(req.body)

    if ([body.categories, body.subcategoryIds, body.languages, body.locations, body.serviceAreas, body.modes, body.specializations].some((value) => value !== undefined && !Array.isArray(value))) {
      return res.status(400).json({ message: 'Lista nuk është e vlefshme' })
    }

    const provider = await updateProviderProfile(req.user!.uid, String(req.params.id), {
      categories: body.categories,
      subcategoryIds: body.subcategoryIds,
      languages: body.languages,
      languageSkills: body.languageSkills,
      locations: body.locations as Location[] | undefined,
      serviceAreas: body.serviceAreas as Location[] | undefined,
      modes: body.modes,
      publicProfile: body.publicProfile,
      experience: body.experience,
      yearsOfExperience: body.yearsOfExperience === undefined ? undefined : body.yearsOfExperience,
      specializations: body.specializations,
      socialLinks: body.socialLinks,
      workExperience: body.workExperience?.map((entry) => ({
        ...entry,
        current: Boolean(entry.current),
      })),
      education: body.education?.map((entry) => ({
        ...entry,
        current: Boolean(entry.current),
      })),
      certifications: body.certifications,
      qualificationClaims: body.qualificationClaims?.map((claim) => ({
        categoryId: claim.categoryId,
        referenceNumber: claim.referenceNumber,
        status: claim.status ?? 'unverified',
      })),
      location: body.location,
      serviceAreaCityIds: body.serviceAreaCityIds,
    })
    return res.json({ provider: toPublicProvider(provider) })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ message: err.issues[0]?.message || 'Të dhënat nuk janë të vlefshme' })
    }
    return res.status(400).json({ message: err instanceof Error ? err.message : 'Profili nuk u përditësua' })
  }
})

router.post(
  '/:id/photo',
  requireAuth,
  requireRole('provider', 'company', 'admin'),
  withImageUpload(imageUpload),
  async (req, res) => {
    let photoUrl: string | undefined
    try {
      photoUrl = await storeUploadedFile(req, 'providers', String(req.params.id), 'Zgjidh një foto për profilin e ekspertit', { label: 'photo' })
      const provider = await updateProviderPhoto(req.user!.uid, String(req.params.id), photoUrl)
      return res.json({ provider: toPublicProvider(provider) })
    } catch (err) {
      await deleteUpload(photoUrl)
      return res.status(400).json({ message: err instanceof Error ? err.message : 'Ngarkimi i fotos dështoi' })
    }
  },
)

router.delete('/:id/cover', requireAuth, requireRole('provider', 'company', 'admin'), async (req, res) => {
  try {
    const provider = await removeProviderCover(req.user!.uid, String(req.params.id))
    return res.json({ provider: toPublicProvider(provider) })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Heqja e sfondit dështoi'
    return res.status(message.includes('leje') ? 403 : message.includes('nuk u gjet') ? 404 : 400).json({ message })
  }
})

router.post(
  '/:id/cover',
  requireAuth,
  requireRole('provider', 'company', 'admin'),
  withImageUpload(imageUpload),
  async (req, res) => {
    let coverUrl: string | undefined
    try {
      coverUrl = await storeUploadedFile(req, 'providers', String(req.params.id), 'Zgjidh një foto për sfondin', { label: 'cover' })
      const provider = await updateProviderCover(req.user!.uid, String(req.params.id), coverUrl)
      return res.json({ provider: toPublicProvider(provider) })
    } catch (err) {
      await deleteUpload(coverUrl)
      return res.status(400).json({ message: err instanceof Error ? err.message : 'Ngarkimi i sfondit dështoi' })
    }
  },
)

router.patch('/:id/moderation', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { decision, reason } = req.body as { decision?: 'approved' | 'rejected'; reason?: string }
    if (decision !== 'approved' && decision !== 'rejected') return res.status(400).json({ message: 'Vendimi nuk është i vlefshëm' })
    const provider = await moderateProviderProfile(String(req.params.id), req.user!.uid, decision, reason)
    return res.json({ provider: toPublicProvider(provider) })
  } catch (err) { return res.status(400).json({ message: err instanceof Error ? err.message : 'Moderimi dështoi' }) }
})

export default router
