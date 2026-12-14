"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const profileDetails_1 = require("../models/profileDetails");
const planService_1 = require("../services/planService");
const catalog_1 = require("../plans/catalog");
const pagination_1 = require("../services/pagination");
const express_1 = require("express");
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const auth_1 = require("../middleware/auth");
const marketplaceCityCounts_1 = require("../services/marketplaceCityCounts");
const mediaService_1 = require("../services/mediaService");
const providerProfileService_1 = require("../services/providerProfileService");
const router = (0, express_1.Router)();
router.use(pagination_1.validatePagination);
const locationInput = zod_1.z.object({
    countryId: zod_1.z.string().refine(mongoose_1.Types.ObjectId.isValid, 'Invalid country ID'),
    cityId: zod_1.z.string().refine(mongoose_1.Types.ObjectId.isValid, 'Invalid city ID'),
});
const areaInput = zod_1.z.array(zod_1.z.string().refine(mongoose_1.Types.ObjectId.isValid, 'Invalid city ID')).max(200);
const monthYearInput = zod_1.z.object({
    month: zod_1.z.number().int().min(1).max(12),
    year: zod_1.z.number().int().min(1950).max(2100),
});
const educationInput = zod_1.z.array(zod_1.z.object({
    institution: zod_1.z.string().trim().min(1).max(160),
    degree: zod_1.z.string().trim().min(1).max(160),
    fieldOfStudy: zod_1.z.string().trim().min(1).max(160),
    from: monthYearInput,
    to: monthYearInput.optional(),
    current: zod_1.z.boolean().optional(),
})).max(20);
const certificationsInput = zod_1.z.array(zod_1.z.object({
    name: zod_1.z.string().trim().min(1).max(160),
    issuer: zod_1.z.string().trim().min(1).max(160),
    year: zod_1.z.number().int().min(1950).max(2100),
    credentialUrl: zod_1.z.string().trim().max(500).optional(),
})).max(30);
router.get('/', async (req, res) => {
    try {
        if (req.query.cityId !== undefined && (typeof req.query.cityId !== 'string' || !mongoose_1.Types.ObjectId.isValid(req.query.cityId)))
            return res.status(400).json({ message: 'City ID i pavlefshëm' });
        return res.json(await (0, providerProfileService_1.listMarketplaceProviderPage)(req.query, (0, pagination_1.paginationInput)(req.query)));
    }
    catch (err) {
        return res.status(500).json({ message: err instanceof Error ? err.message : 'Profilet nuk u ngarkuan' });
    }
});
// GET /api/providers/city-counts - experts (or companies) per Kosovo city for the 3D map, with the listing's filters
router.get('/city-counts', async (req, res) => {
    try {
        res.set('Cache-Control', 'public, max-age=60');
        return res.json(await (0, marketplaceCityCounts_1.marketplaceCityCounts)(req.query));
    }
    catch (err) {
        return res.status(500).json({ message: err instanceof Error ? err.message : 'Numrat sipas qyteteve nuk u ngarkuan' });
    }
});
router.get('/mine', auth_1.requireAuth, (0, auth_1.requireRole)('provider', 'company', 'admin'), async (req, res) => {
    try {
        const profiles = await (0, providerProfileService_1.listMyProviderProfiles)(req.user.uid);
        return res.json({ providers: await Promise.all(profiles.map(async (profile) => {
                const pro = await (0, planService_1.isPro)(req.user.uid, profile.providerType === 'business' ? 'company' : 'provider');
                return { ...(0, providerProfileService_1.toPublicProvider)(profile), editLimits: { description: pro ? catalog_1.PLAN_LIMITS.proBio : catalog_1.PLAN_LIMITS.basicBio, career: pro } };
            })) });
    }
    catch (err) {
        return res.status(400).json({ message: err instanceof Error ? err.message : 'Profilet nuk u ngarkuan' });
    }
});
router.post('/', auth_1.requireAuth, (0, auth_1.requireRole)('provider', 'company', 'admin'), async (req, res) => {
    try {
        const body = req.body;
        if (!['individual', 'business'].includes(body.providerType || '') || !Array.isArray(body.categories) || !body.publicProfile?.displayName?.trim()) {
            return res.status(400).json({ message: 'Lloji, emri dhe kategoritë janë të detyrueshme' });
        }
        const locationFields = zod_1.z.object({ location: locationInput.optional(), serviceAreaCityIds: areaInput.optional() }).parse(body);
        // Only known text fields; a photo must be one of this account's own uploads, and covers only arrive through
        // the cover upload. (Copying the whole object let a caller set any photo or cover URL.)
        const sent = body.publicProfile;
        const photoUrl = (0, mediaService_1.ownUploadPath)(sent.photoUrl, [
            (0, mediaService_1.uploadFolder)('profiles', req.user.uid),
            ...(body.businessId ? [(0, mediaService_1.uploadFolder)('companies', body.businessId)] : []),
        ]);
        const provider = await (0, providerProfileService_1.createProviderProfile)({
            ownerUid: req.user.uid,
            providerType: body.providerType,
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
        });
        return res.status(201).json({ provider: (0, providerProfileService_1.toPublicProvider)(provider) });
    }
    catch (err) {
        return res.status(400).json({ message: err instanceof Error ? err.message : 'Profili nuk u krijua' });
    }
});
router.patch('/:id', auth_1.requireAuth, (0, auth_1.requireRole)('provider', 'company', 'admin'), async (req, res) => {
    try {
        const body = zod_1.z.object({
            categories: zod_1.z.array(zod_1.z.string()).optional(),
            subcategoryIds: zod_1.z.array(zod_1.z.string()).optional(),
            languages: zod_1.z.array(zod_1.z.string()).optional(),
            languageSkills: profileDetails_1.languageSkillsInput.optional(),
            locations: zod_1.z.array(zod_1.z.any()).optional(),
            serviceAreas: zod_1.z.array(zod_1.z.any()).optional(),
            modes: zod_1.z.array(zod_1.z.enum(['online', 'on_site'])).optional(),
            experience: zod_1.z.string().optional(),
            yearsOfExperience: zod_1.z.number().int().min(0).max(60).nullable().optional(),
            specializations: zod_1.z.array(zod_1.z.string()).optional(),
            socialLinks: zod_1.z.record(zod_1.z.string(), zod_1.z.string().optional()).nullable().optional(),
            publicProfile: zod_1.z.object({
                displayName: zod_1.z.string().optional(),
                title: zod_1.z.string().optional(),
                shortDescription: zod_1.z.string().optional(),
                description: zod_1.z.string().optional(),
                photoUrl: zod_1.z.string().optional(),
                publicEmail: zod_1.z.string().optional(),
                publicPhone: zod_1.z.string().optional(),
            }).optional(),
            qualificationClaims: zod_1.z.array(zod_1.z.object({
                categoryId: zod_1.z.string(),
                referenceNumber: zod_1.z.string().optional(),
                status: zod_1.z.enum(['unverified', 'verified', 'rejected']).optional(),
            })).optional(),
            workExperience: profileDetails_1.workExperienceInput.optional(),
            education: educationInput.optional(),
            certifications: certificationsInput.optional(),
            location: locationInput.nullable().optional(),
            serviceAreaCityIds: areaInput.optional(),
        }).parse(req.body);
        if ([body.categories, body.subcategoryIds, body.languages, body.locations, body.serviceAreas, body.modes, body.specializations].some((value) => value !== undefined && !Array.isArray(value))) {
            return res.status(400).json({ message: 'Lista nuk është e vlefshme' });
        }
        const provider = await (0, providerProfileService_1.updateProviderProfile)(req.user.uid, String(req.params.id), {
            categories: body.categories,
            subcategoryIds: body.subcategoryIds,
            languages: body.languages,
            languageSkills: body.languageSkills,
            locations: body.locations,
            serviceAreas: body.serviceAreas,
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
        });
        return res.json({ provider: (0, providerProfileService_1.toPublicProvider)(provider) });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ message: err.issues[0]?.message || 'Të dhënat nuk janë të vlefshme' });
        }
        return res.status(400).json({ message: err instanceof Error ? err.message : 'Profili nuk u përditësua' });
    }
});
router.post('/:id/photo', auth_1.requireAuth, (0, auth_1.requireRole)('provider', 'company', 'admin'), (0, mediaService_1.withImageUpload)(mediaService_1.imageUpload), async (req, res) => {
    let photoUrl;
    try {
        photoUrl = await (0, mediaService_1.storeUploadedFile)(req, 'providers', String(req.params.id), 'Zgjidh një foto për profilin e ekspertit', { label: 'photo' });
        const provider = await (0, providerProfileService_1.updateProviderPhoto)(req.user.uid, String(req.params.id), photoUrl);
        return res.json({ provider: (0, providerProfileService_1.toPublicProvider)(provider) });
    }
    catch (err) {
        await (0, mediaService_1.deleteUpload)(photoUrl);
        return res.status(400).json({ message: err instanceof Error ? err.message : 'Ngarkimi i fotos dështoi' });
    }
});
router.delete('/:id/cover', auth_1.requireAuth, (0, auth_1.requireRole)('provider', 'company', 'admin'), async (req, res) => {
    try {
        const provider = await (0, providerProfileService_1.removeProviderCover)(req.user.uid, String(req.params.id));
        return res.json({ provider: (0, providerProfileService_1.toPublicProvider)(provider) });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Heqja e sfondit dështoi';
        return res.status(message.includes('leje') ? 403 : message.includes('nuk u gjet') ? 404 : 400).json({ message });
    }
});
router.post('/:id/cover', auth_1.requireAuth, (0, auth_1.requireRole)('provider', 'company', 'admin'), (0, mediaService_1.withImageUpload)(mediaService_1.imageUpload), async (req, res) => {
    let coverUrl;
    try {
        coverUrl = await (0, mediaService_1.storeUploadedFile)(req, 'providers', String(req.params.id), 'Zgjidh një foto për sfondin', { label: 'cover' });
        const provider = await (0, providerProfileService_1.updateProviderCover)(req.user.uid, String(req.params.id), coverUrl);
        return res.json({ provider: (0, providerProfileService_1.toPublicProvider)(provider) });
    }
    catch (err) {
        await (0, mediaService_1.deleteUpload)(coverUrl);
        return res.status(400).json({ message: err instanceof Error ? err.message : 'Ngarkimi i sfondit dështoi' });
    }
});
router.patch('/:id/moderation', auth_1.requireAuth, (0, auth_1.requireRole)('admin'), async (req, res) => {
    try {
        const { decision, reason } = req.body;
        if (decision !== 'approved' && decision !== 'rejected')
            return res.status(400).json({ message: 'Vendimi nuk është i vlefshëm' });
        const provider = await (0, providerProfileService_1.moderateProviderProfile)(String(req.params.id), req.user.uid, decision, reason);
        return res.json({ provider: (0, providerProfileService_1.toPublicProvider)(provider) });
    }
    catch (err) {
        return res.status(400).json({ message: err instanceof Error ? err.message : 'Moderimi dështoi' });
    }
});
exports.default = router;
//# sourceMappingURL=providerProfile.routes.js.map