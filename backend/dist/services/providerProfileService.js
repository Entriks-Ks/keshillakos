"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateProviderLocations = validateProviderLocations;
exports.createProviderProfile = createProviderProfile;
exports.listMyProviderProfiles = listMyProviderProfiles;
exports.ensureBusinessProviderProfile = ensureBusinessProviderProfile;
exports.listPublishedProviderProfiles = listPublishedProviderProfiles;
exports.assertCanManageProvider = assertCanManageProvider;
exports.toPublicProvider = toPublicProvider;
exports.listMarketplaceProviders = listMarketplaceProviders;
exports.listMarketplaceProviderPage = listMarketplaceProviderPage;
exports.getMarketplaceProviderByUid = getMarketplaceProviderByUid;
exports.updateProviderProfile = updateProviderProfile;
exports.updateProviderPhoto = updateProviderPhoto;
exports.updateProviderCover = updateProviderCover;
exports.removeProviderCover = removeProviderCover;
exports.moderateProviderProfile = moderateProviderProfile;
exports.providerProfilesToLegacyExperts = providerProfilesToLegacyExperts;
const profileDetails_1 = require("../models/profileDetails");
const notificationService_1 = require("./notificationService");
const marketplaceQuery_1 = require("./marketplaceQuery");
const lawyerDirectoryService_1 = require("./lawyerDirectoryService");
const pagination_1 = require("./pagination");
const mongoose_1 = require("mongoose");
const Business_1 = require("../models/Business");
const Category_1 = require("../models/Category");
const City_1 = require("../models/City");
const Country_1 = require("../models/Country");
const ProviderProfile_1 = require("../models/ProviderProfile");
const ServiceOffer_1 = require("../models/ServiceOffer");
const AvailabilitySlot_1 = require("../models/AvailabilitySlot");
const Subcategory_1 = require("../models/Subcategory");
const User_1 = require("../models/User");
const socialLinks_1 = require("../models/socialLinks");
const providerCareer_1 = require("../models/providerCareer");
const domainService_1 = require("./domainService");
const businessService_1 = require("./businessService");
const mediaService_1 = require("./mediaService");
const ratingService_1 = require("./ratingService");
const planService_1 = require("./planService");
const catalog_1 = require("../plans/catalog");
const providerPublicService_1 = require("./providerPublicService");
async function validateSubcategoryIds(categoryStableIds, subcategoryIds) {
    if (subcategoryIds === undefined)
        return;
    if (subcategoryIds.some((id) => !mongoose_1.Types.ObjectId.isValid(id)) || new Set(subcategoryIds).size !== subcategoryIds.length) {
        throw new Error('Nënkategoritë janë të pavlefshme');
    }
    if (!subcategoryIds.length)
        return;
    const categories = await Category_1.Category.find({ portal: domainService_1.DEFAULT_PORTAL, stableId: { $in: categoryStableIds }, status: 'active' }).select('_id').lean();
    const categoryObjectIds = new Set(categories.map((category) => String(category._id)));
    if (!categoryObjectIds.size)
        throw new Error('Kategoria nuk ekziston');
    const children = await Subcategory_1.Subcategory.find({ _id: { $in: subcategoryIds }, isActive: true }).select('categoryId').lean();
    if (children.length !== subcategoryIds.length || children.some((child) => !categoryObjectIds.has(String(child.categoryId)))) {
        throw new Error('Nënkategoria nuk përputhet me kategorinë');
    }
}
function uniqueText(values = []) {
    return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}
async function validateProviderLocations(location, serviceAreaCityIds) {
    if (location) {
        if (!mongoose_1.Types.ObjectId.isValid(location.countryId) || !mongoose_1.Types.ObjectId.isValid(location.cityId))
            throw new Error('Lokacioni është i pavlefshëm');
        const [country, city] = await Promise.all([
            Country_1.Country.exists({ _id: location.countryId, isActive: true }),
            City_1.City.exists({ _id: location.cityId, countryId: location.countryId, isActive: true }),
        ]);
        if (!country || !city)
            throw new Error('Qyteti dhe shteti nuk përputhen ose nuk janë aktivë');
    }
    if (serviceAreaCityIds !== undefined) {
        if (serviceAreaCityIds.some((id) => !mongoose_1.Types.ObjectId.isValid(id)) || new Set(serviceAreaCityIds).size !== serviceAreaCityIds.length)
            throw new Error('Qytetet e zonës së shërbimit janë të pavlefshme');
        if (serviceAreaCityIds.length) {
            const cities = await City_1.City.find({ _id: { $in: serviceAreaCityIds }, isActive: true }).select('countryId').lean();
            const countries = await Country_1.Country.find({ _id: { $in: cities.map((city) => city.countryId) }, isActive: true }).select('_id').lean();
            const activeCountryIds = new Set(countries.map((country) => String(country._id)));
            if (cities.length !== serviceAreaCityIds.length || cities.some((city) => !activeCountryIds.has(String(city.countryId))))
                throw new Error('Zona e shërbimit përmban qytete joaktive ose të pavlefshme');
        }
    }
}
async function createProviderProfile(input) {
    const ownerUser = await (0, businessService_1.userIdForUid)(input.ownerUid);
    const categories = uniqueText(input.categories);
    if (!categories.length || !(await Promise.all(categories.map((id) => (0, domainService_1.findDomainById)(id)))).every(Boolean)) {
        throw new Error('Kategoria nuk ekziston');
    }
    if (!input.publicProfile?.displayName?.trim() && input.providerType === 'business') {
        throw new Error('Emri publik është i detyrueshëm');
    }
    if (input.providerType === 'business' && !input.businessId)
        throw new Error('Biznesi është i detyrueshëm');
    if (input.businessId)
        await (0, businessService_1.ownedBusinessById)(input.ownerUid, input.businessId);
    await validateProviderLocations(input.location, input.serviceAreaCityIds);
    await validateSubcategoryIds(categories, input.subcategoryIds);
    const owner = await User_1.User.findById(ownerUser).select('firstName lastName name profilePhoto').lean();
    if (!owner)
        throw new Error('Përdoruesi nuk u gjet');
    const personalName = [owner.firstName, owner.lastName].filter(Boolean).join(' ').trim() || owner.name?.trim();
    const displayName = input.providerType === 'business'
        ? (input.publicProfile.displayName?.trim() || personalName)
        : (personalName || input.publicProfile.displayName?.trim());
    if (!displayName)
        throw new Error('Emri i përdoruesit është i detyrueshëm');
    const publicProfile = {
        ...input.publicProfile,
        displayName,
        photoUrl: input.publicProfile.photoUrl || (input.providerType === 'business' ? undefined : owner.profilePhoto),
    };
    return ProviderProfile_1.ProviderProfile.create({
        providerType: input.providerType,
        ownerUser,
        business: input.businessId ? new mongoose_1.Types.ObjectId(input.businessId) : undefined,
        categories,
        subcategoryIds: (input.subcategoryIds ?? []).map((id) => new mongoose_1.Types.ObjectId(id)),
        languages: uniqueText(input.languages),
        locations: input.locations ?? [],
        serviceAreas: input.serviceAreas ?? [],
        location: input.location,
        serviceAreaCityIds: input.serviceAreaCityIds ?? [],
        modes: [...new Set(input.modes ?? [])],
        experience: input.experience?.trim() || undefined,
        publicProfile,
        qualificationClaims: input.qualificationClaims,
        // Ownership exists immediately; verification/moderation stay separate from capability.
        status: 'draft',
        moderation: { status: 'pending' },
    });
}
async function listMyProviderProfiles(uid) {
    const userId = await (0, businessService_1.userIdForUid)(uid);
    const managedBusinesses = await Business_1.Business.find({ $or: [{ owners: userId }, { members: { $elemMatch: { user: userId, role: 'manager' } } }] }).select('_id').lean();
    return ProviderProfile_1.ProviderProfile.find({ $or: [
            { ownerUser: userId },
            { business: { $in: managedBusinesses.map((business) => business._id) } },
        ] }).sort({ createdAt: -1 });
}
/** Find or create the company ProviderProfile used for company-owned service offers. */
async function ensureBusinessProviderProfile(uid, businessId, categoryStableId) {
    if (!mongoose_1.Types.ObjectId.isValid(businessId))
        throw new Error('Business ID i pavlefshëm');
    const { business } = await (0, businessService_1.ownedBusinessById)(uid, businessId);
    const existing = await ProviderProfile_1.ProviderProfile.findOne({ business: business._id, providerType: 'business' });
    if (existing) {
        if (existing.status === 'suspended')
            throw new Error('Profili i kompanisë është pezulluar');
        if (categoryStableId && !existing.categories.includes(categoryStableId)) {
            existing.categories.push(categoryStableId);
            await existing.save();
        }
        return existing;
    }
    return createProviderProfile({
        ownerUid: uid,
        providerType: 'business',
        businessId: String(business._id),
        categories: [categoryStableId],
        languages: [],
        modes: ['online', 'on_site'],
        location: business.location
            ? { countryId: String(business.location.countryId), cityId: String(business.location.cityId) }
            : undefined,
        publicProfile: {
            displayName: business.publicName,
            description: business.description,
            photoUrl: business.logoUrl,
            publicEmail: business.contactEmail,
            publicPhone: business.contactPhone,
        },
    });
}
async function listPublishedProviderProfiles(cityId) {
    const profiles = await ProviderProfile_1.ProviderProfile.find({
        status: 'published', 'moderation.status': 'approved',
        ...(cityId ? { serviceAreaCityIds: new mongoose_1.Types.ObjectId(cityId) } : {}),
    })
        .select('-qualificationClaims -moderation.reason')
        .sort({ updatedAt: -1, _id: -1 }).limit(0);
    return withActiveBusiness(profiles);
}
/** Business profiles are only public while their business is active. */
async function withActiveBusiness(profiles) {
    const ids = profiles.map((profile) => profile.business).filter((id) => Boolean(id));
    if (!ids.length)
        return profiles;
    const activeBusinesses = await Business_1.Business.find({ _id: { $in: ids }, status: 'active' }).select('_id').lean();
    const activeIds = new Set(activeBusinesses.map((business) => String(business._id)));
    return profiles.filter((profile) => !profile.business || activeIds.has(String(profile.business)));
}
async function loadManagedProvider(uid, id) {
    if (!mongoose_1.Types.ObjectId.isValid(id))
        throw new Error('Provider ID i pavlefshëm');
    const userId = await (0, businessService_1.userIdForUid)(uid);
    const profile = await ProviderProfile_1.ProviderProfile.findById(id);
    if (!profile)
        throw new Error('Profili nuk u gjet');
    const business = profile.business ? await Business_1.Business.findById(profile.business) : null;
    if (!profile.ownerUser.equals(userId) && (!business || !(0, businessService_1.canManageBusiness)(business, userId))) {
        throw new Error('Nuk ke leje për këtë profil');
    }
    return profile;
}
async function assertCanManageProvider(uid, id) {
    await loadManagedProvider(uid, id);
}
function toPublicProvider(profile) {
    return {
        id: String(profile._id),
        _id: String(profile._id),
        providerType: profile.providerType,
        businessId: profile.business ? String(profile.business) : undefined,
        categories: profile.categories,
        subcategoryIds: (profile.subcategoryIds ?? []).map(String),
        languages: profile.languages,
        languageSkills: (0, profileDetails_1.reconcileLanguageSkills)(profile.languages, profile.languageSkills),
        locations: profile.locations,
        serviceAreas: profile.serviceAreas,
        location: profile.location
            ? { countryId: String(profile.location.countryId), cityId: String(profile.location.cityId) }
            : undefined,
        serviceAreaCityIds: (profile.serviceAreaCityIds ?? []).map(String),
        modes: profile.modes,
        yearsOfExperience: profile.yearsOfExperience,
        experience: profile.experience || '',
        specializations: profile.specializations ?? [],
        socialLinks: profile.socialLinks || {},
        workExperience: profile.workExperience ?? [],
        education: profile.education ?? [],
        certifications: profile.certifications ?? [],
        publicProfile: profile.publicProfile,
        verification: profile.verification,
        qualificationClaims: profile.qualificationClaims,
        updatedAt: profile.updatedAt,
    };
}
/** Marketplace directory cards (experts + companies) with owner uid and ratings. */
async function listMarketplaceProviders(cityId) {
    return serializeMarketplaceProviders(await listPublishedProviderProfiles(cityId));
}
async function listMarketplaceProviderPage(query, input) {
    await (0, ratingService_1.backfillUnmoderatedPendingReviews)();
    // Notaries are listed only from the register: the notary filter keeps registered companies but no registered experts.
    const registered = query.profession === 'notary'
        ? [...(0, marketplaceQuery_1.providerDirectoryPipeline)(query, false), { $match: { providerType: 'business' } }]
        : (0, marketplaceQuery_1.providerDirectoryPipeline)(query, false);
    const directory = await (0, lawyerDirectoryService_1.lawyerDirectoryUnion)(query);
    const combined = directory ? [...registered, directory] : registered;
    const counts = await ProviderProfile_1.ProviderProfile.aggregate([...combined, { $group: { _id: '$providerType', total: { $sum: 1 } } }]);
    const experts = counts.find((item) => item._id === 'individual')?.total ?? 0;
    const companies = counts.find((item) => item._id === 'business')?.total ?? 0;
    if (query.countsOnly === 'true')
        return { providers: [], pagination: (0, pagination_1.paginationMeta)(input, experts + companies), counts: { experts, companies } };
    const type = query.tab === 'companies' ? 'business' : query.tab === 'experts' ? 'individual' : undefined;
    // Directory rows join both tabs: lawyers and notaries as experts, ARBK law firms as companies.
    const mixed = Boolean(directory);
    const pipeline = mixed ? combined : registered;
    const selected = type ? [...pipeline, { $match: { providerType: type } }] : pipeline;
    const result = await (0, pagination_1.queryPage)(input, () => Promise.resolve(type === 'individual' ? experts : type === 'business' ? companies : experts + companies), (skip, limit) => ProviderProfile_1.ProviderProfile.aggregate([...selected, (0, marketplaceQuery_1.marketplaceOrder)(query, true, mixed), { $skip: skip }, { $limit: limit },
        { $project: { _id: 1, ratingAverage: 1, ratingCount: 1, directory: 1 } }]));
    const registeredRows = result.items.filter(row => !row.directory);
    const profiles = registeredRows.length ? await ProviderProfile_1.ProviderProfile.find({ _id: { $in: registeredRows.map((row) => row._id) } }).select('-qualificationClaims -moderation.reason') : [];
    const byId = new Map(profiles.map((profile) => [String(profile._id), profile]));
    const ordered = registeredRows.flatMap((row) => { const profile = byId.get(String(row._id)); return profile ? [profile] : []; });
    const providers = await serializeMarketplaceProviders(ordered, new Map(registeredRows.map((row) => [String(row._id), { average: row.ratingAverage, count: row.ratingCount }])));
    const providerIds = new Set(providers.map(provider => provider.id));
    const expertOrder = mixed ? result.items.flatMap(row => row.directory ? [row.directory] : providerIds.has(String(row._id)) ? [{ kind: 'registered', id: String(row._id) }] : []) : undefined;
    return { providers, expertOrder, pagination: result.pagination, counts: { experts, companies } };
}
/**
 * Public profile page: the owner's published profile, serialized exactly like the
 * directory cards, plus the career and social fields only the profile page shows.
 */
async function getMarketplaceProviderByUid(uid, providerType) {
    let owner = await User_1.User.findOne({ uid }).select('_id').lean();
    if (!owner && mongoose_1.Types.ObjectId.isValid(uid)) {
        owner = await User_1.User.findById(uid).select('_id').lean();
    }
    if (!owner) {
        const userDoc = await (0, providerPublicService_1.resolveProviderUser)(uid);
        if (userDoc)
            owner = { _id: userDoc._id };
    }
    if (!owner)
        return null;
    const found = await ProviderProfile_1.ProviderProfile.findOne({
        ownerUser: owner._id,
        providerType,
        status: 'published',
        'moderation.status': 'approved',
    })
        .select('-qualificationClaims -moderation.reason')
        .sort({ updatedAt: -1 });
    if (!found)
        return null;
    const [profile] = await withActiveBusiness([found]);
    if (!profile)
        return null;
    const [card] = await serializeMarketplaceProviders([profile]);
    if (!card)
        return null;
    const monthYear = (value) => value ? { month: value.month, year: value.year } : undefined;
    const socialLinks = {};
    for (const key of socialLinks_1.SOCIAL_LINK_KEYS) {
        const url = profile.socialLinks?.[key];
        if (url)
            socialLinks[key] = url;
    }
    const about = profile.publicProfile.description ?? profile.publicProfile.shortDescription ?? profile.experience ?? '';
    const pro = await (0, planService_1.isPro)(uid, providerType === 'business' ? 'company' : 'provider');
    return {
        ...card,
        plan: pro ? 'pro' : 'basic',
        about: (0, planService_1.clampBio)(about, pro),
        socialLinks: pro ? socialLinks : {},
        languageSkills: pro ? (0, profileDetails_1.reconcileLanguageSkills)(profile.languages, profile.languageSkills) : [],
        workExperience: pro ? (profile.workExperience ?? []).map((entry) => ({
            position: entry.position,
            organization: entry.organization,
            from: monthYear(entry.from),
            to: entry.current ? undefined : monthYear(entry.to),
            current: Boolean(entry.current),
            description: entry.description || '',
        })) : [],
        education: pro ? (profile.education ?? []).slice(0, catalog_1.PLAN_LIMITS.references).map((entry) => ({
            institution: entry.institution,
            degree: entry.degree,
            fieldOfStudy: entry.fieldOfStudy,
            from: monthYear(entry.from),
            to: entry.current ? undefined : monthYear(entry.to),
            current: Boolean(entry.current),
        })) : [],
        certifications: pro ? (profile.certifications ?? []).slice(0, catalog_1.PLAN_LIMITS.qualifications).map((entry) => ({
            name: entry.name,
            issuer: entry.issuer,
            year: entry.year,
            credentialUrl: entry.credentialUrl || '',
        })) : [],
    };
}
async function serializeMarketplaceProviders(profiles, marketplaceRatings) {
    if (!profiles.length)
        return [];
    const ownerIds = profiles.map((profile) => profile.ownerUser);
    const businessIds = profiles.map((profile) => profile.business).filter((id) => Boolean(id));
    const cityIds = profiles.flatMap((profile) => [
        profile.location?.cityId,
        ...profile.serviceAreaCityIds,
    ].filter((id) => Boolean(id)));
    const categoryKeys = [...new Set(profiles.flatMap((profile) => profile.categories ?? []).filter((id) => typeof id === 'string' && id))];
    const categoryObjectIds = categoryKeys.filter((id) => mongoose_1.Types.ObjectId.isValid(id) && /^[a-f\d]{24}$/i.test(id));
    const [users, businesses, cities, categories, offerCounts, teamBusinesses] = await Promise.all([
        User_1.User.find({ _id: { $in: ownerIds } }).select('uid role roles').lean(),
        businessIds.length
            ? Business_1.Business.find({ _id: { $in: businessIds } })
                .select('publicName logoUrl website contactPhone contactEmail members owners status verification')
                .lean()
            : Promise.resolve([]),
        cityIds.length ? City_1.City.find({ _id: { $in: cityIds } }).select('name.sq').lean() : Promise.resolve([]),
        categoryKeys.length
            ? Category_1.Category.find({
                $or: [
                    { stableId: { $in: categoryKeys } },
                    { slug: { $in: categoryKeys } },
                    ...(categoryObjectIds.length ? [{ _id: { $in: categoryObjectIds } }] : []),
                ],
            }).select('stableId slug name.sq labels').lean()
            : Promise.resolve([]),
        ServiceOffer_1.ServiceOffer.aggregate([
            {
                $match: {
                    providerProfile: { $in: profiles.map((profile) => profile._id) },
                    status: 'published',
                    visibility: 'public',
                    'moderation.status': 'approved',
                },
            },
            { $group: { _id: '$providerProfile', count: { $sum: 1 }, subcategoryIds: { $addToSet: '$subcategoryId' }, priceFrom: { $min: '$price.amountFrom' } } },
        ]),
        Business_1.Business.find({
            status: 'active',
            $or: [
                { owners: { $in: ownerIds } },
                { 'members.user': { $in: ownerIds } },
            ],
        }).select('publicName owners members website contactPhone').lean(),
    ]);
    const memberIds = [
        ...new Set(businesses.flatMap((business) => [
            ...(business.owners ?? []),
            ...(business.members ?? []).map((member) => member.user),
        ]).map(String)),
    ];
    const featuredProfiles = memberIds.length
        ? await ProviderProfile_1.ProviderProfile.find({
            ownerUser: { $in: memberIds },
            providerType: 'individual',
            status: 'published',
            'moderation.status': 'approved',
        }).select('ownerUser publicProfile').lean()
        : [];
    const featuredUsers = featuredProfiles.length
        ? await User_1.User.find({ _id: { $in: featuredProfiles.map((profile) => profile.ownerUser) } }).select('uid').lean()
        : [];
    const featuredUidByOwner = new Map(featuredUsers.map((user) => [String(user._id), user.uid || '']));
    const featuredByOwner = new Map(featuredProfiles.map((profile) => [String(profile.ownerUser), profile]));
    const uidByOwner = new Map(users.map((user) => [String(user._id), user.uid || '']));
    const businessById = new Map(businesses.map((business) => [String(business._id), business]));
    const cityNameById = new Map(cities.map((city) => [String(city._id), city.name.sq]));
    const categoryLabelByKey = new Map();
    for (const category of categories) {
        const labels = category.labels;
        const fromMap = labels instanceof Map ? labels.get('sq') : labels?.sq;
        const label = fromMap || category.name?.sq;
        if (!label)
            continue;
        for (const key of [String(category._id), category.stableId, category.slug]) {
            if (key)
                categoryLabelByKey.set(key, label);
        }
    }
    const categoryLabelsFor = (ids) => [
        ...new Set((ids ?? []).map((id) => categoryLabelByKey.get(id)).filter((label) => Boolean(label))),
    ];
    const serviceCountByProfile = new Map(offerCounts.map((row) => [String(row._id), row.count]));
    const offerSubcategoriesByProfile = new Map(offerCounts.map((row) => [String(row._id), row.subcategoryIds ?? []]));
    // Card facts: cheapest published price and the next open appointment slot.
    const priceFromByProfile = new Map(offerCounts
        .filter((row) => typeof row.priceFrom === 'number')
        .map((row) => [String(row._id), row.priceFrom]));
    const nextSlots = await AvailabilitySlot_1.AvailabilitySlot.aggregate([
        { $match: { providerProfile: { $in: profiles.map((profile) => profile._id) }, status: 'open', startAt: { $gte: new Date() } } },
        { $group: { _id: '$providerProfile', startAt: { $min: '$startAt' } } },
    ]);
    const nextSlotByProfile = new Map(nextSlots.map((row) => [String(row._id), row.startAt]));
    const companyByMember = new Map();
    for (const business of teamBusinesses) {
        for (const owner of business.owners ?? []) {
            companyByMember.set(String(owner), {
                name: business.publicName,
                website: business.website,
                phone: business.contactPhone,
            });
        }
        for (const member of business.members ?? []) {
            companyByMember.set(String(member.user), {
                name: business.publicName,
                website: business.website,
                phone: business.contactPhone,
            });
        }
    }
    const ratings = marketplaceRatings ? undefined : await (0, ratingService_1.getStatsForProviders)([...uidByOwner.values()].filter(Boolean));
    const adminOwnerIds = new Set(users.filter(owner => owner.role === 'admin' || owner.roles?.includes('admin')).map(owner => String(owner._id)));
    const proSets = await (0, planService_1.liveProUids)();
    const cards = profiles.filter(profile => !adminOwnerIds.has(String(profile.ownerUser))).map((profile) => {
        const uid = uidByOwner.get(String(profile.ownerUser)) || '';
        const business = profile.business ? businessById.get(String(profile.business)) : undefined;
        const rating = marketplaceRatings?.get(String(profile._id)) ?? ratings?.get(uid);
        const isCompany = profile.providerType === 'business';
        const locationLabel = (profile.location?.cityId && cityNameById.get(String(profile.location.cityId)))
            || (profile.serviceAreaCityIds[0] && cityNameById.get(String(profile.serviceAreaCityIds[0])))
            || profile.serviceAreas[0]?.cityName
            || profile.locations[0]?.cityName
            || (profile.modes.includes('online') ? 'Online' : '');
        const name = isCompany
            ? (business?.publicName || profile.publicProfile.displayName)
            : profile.publicProfile.displayName;
        const affiliation = !isCompany ? companyByMember.get(String(profile.ownerUser)) : undefined;
        const featuredMemberId = isCompany
            ? [...(business?.members ?? []).map((member) => String(member.user)), ...(business?.owners ?? []).map(String)]
                .find((id) => featuredByOwner.has(id))
            : undefined;
        const featured = featuredMemberId ? featuredByOwner.get(featuredMemberId) : undefined;
        const featuredUid = featuredMemberId ? featuredUidByOwner.get(featuredMemberId) : undefined;
        return {
            id: String(profile._id),
            uid,
            providerType: profile.providerType,
            businessId: profile.business ? String(profile.business) : undefined,
            name,
            title: profile.publicProfile.title || '',
            photoUrl: profile.publicProfile.photoUrl || (isCompany ? business?.logoUrl : undefined) || '',
            description: profile.publicProfile.shortDescription || profile.publicProfile.description || profile.experience || '',
            location: locationLabel || '',
            languages: profile.languages ?? [],
            modes: profile.modes ?? [],
            categories: profile.categories ?? [],
            categoryLabels: categoryLabelsFor(profile.categories),
            subcategoryIds: [
                ...new Set([...(profile.subcategoryIds ?? []), ...(offerSubcategoriesByProfile.get(String(profile._id)) ?? [])]
                    .filter((id) => Boolean(id))
                    .map(String)),
            ],
            specializations: profile.specializations ?? [],
            yearsOfExperience: profile.yearsOfExperience,
            experience: profile.experience || '',
            verification: profile.verification,
            ratingAverage: rating?.average ?? 0,
            ratingCount: rating?.count ?? 0,
            expertCount: isCompany ? (business?.members?.length ?? 0) : undefined,
            serviceCount: serviceCountByProfile.get(String(profile._id)) ?? 0,
            priceFrom: priceFromByProfile.get(String(profile._id)),
            nextSlotAt: nextSlotByProfile.get(String(profile._id))?.toISOString(),
            publicPhone: profile.publicProfile.publicPhone || business?.contactPhone || affiliation?.phone || '',
            publicEmail: profile.publicProfile.publicEmail || business?.contactEmail || '',
            website: business?.website || affiliation?.website || '',
            companyName: affiliation?.name || '',
            featuredExpert: featured && featuredUid ? {
                uid: featuredUid,
                name: featured.publicProfile.displayName,
                title: featured.publicProfile.title || '',
                photoUrl: featured.publicProfile.photoUrl || '',
            } : undefined,
            updatedAt: profile.updatedAt,
            createdAt: profile.createdAt,
        };
    }).filter((item) => Boolean(item.uid));
    return cards.map((card) => {
        const pro = card.providerType === 'business' ? proSets.companies.has(card.uid) : proSets.providers.has(card.uid);
        if (pro)
            return { ...card, plan: 'pro' };
        return {
            ...card,
            plan: 'basic',
            photoUrl: '',
            description: (0, planService_1.clampBio)(card.description || '', false),
            languages: [],
            specializations: [],
            yearsOfExperience: undefined,
            experience: '',
            website: '',
            serviceCount: 0,
            featuredExpert: card.featuredExpert ? { ...card.featuredExpert, photoUrl: '' } : undefined,
        };
    });
}
async function updateProviderProfile(uid, id, changes) {
    const profile = await loadManagedProvider(uid, id);
    if (changes.publicProfile) {
        // Photos and covers must be this profile's own uploads (or stay as they are). The owner may also use their
        // account photo, and a company profile its company's uploads; nobody can point at another account's file.
        const ownFolders = [(0, mediaService_1.uploadFolder)('providers', String(profile._id))];
        if (profile.ownerUser.equals(await (0, businessService_1.userIdForUid)(uid)))
            ownFolders.push((0, mediaService_1.uploadFolder)('profiles', uid));
        if (profile.business)
            ownFolders.push((0, mediaService_1.uploadFolder)('companies', String(profile.business)));
        changes.publicProfile.photoUrl = (0, mediaService_1.ownUploadPath)(changes.publicProfile.photoUrl, ownFolders, profile.publicProfile?.photoUrl) ?? undefined;
        changes.publicProfile.coverUrl = (0, mediaService_1.ownUploadPath)(changes.publicProfile.coverUrl, [(0, mediaService_1.uploadFolder)('providers', String(profile._id))], profile.publicProfile?.coverUrl) ?? undefined;
    }
    const pro = await (0, planService_1.isPro)(uid, profile.providerType === 'business' ? 'company' : 'provider');
    if (!pro) {
        if (changes.languageSkills !== undefined || changes.workExperience !== undefined)
            throw new Error('profileDetails.proRequired');
        const description = changes.publicProfile?.description || changes.publicProfile?.shortDescription || '';
        if (description.length > catalog_1.PLAN_LIMITS.basicBio)
            throw new Error('Përshkrimi në planin Basic mund të ketë deri në 250 karaktere.');
        if (changes.publicProfile?.photoUrl || changes.publicProfile?.coverUrl)
            throw new Error('Fotot e profilit janë pjesë e planit Pro.');
        changes.languages = undefined;
        changes.specializations = undefined;
        changes.socialLinks = undefined;
        changes.certifications = undefined;
        changes.workExperience = undefined;
        changes.education = undefined;
        changes.experience = undefined;
        changes.yearsOfExperience = undefined;
    }
    else {
        const description = changes.publicProfile?.description || '';
        if (description.length > catalog_1.PLAN_LIMITS.proBio)
            throw new Error('Përshkrimi në planin Pro mund të ketë deri në 2,000 karaktere.');
        if ((changes.specializations?.length ?? 0) > catalog_1.PLAN_LIMITS.specialties)
            throw new Error('Pro lejon deri në 10 specialitete.');
        if ((changes.certifications?.length ?? 0) > catalog_1.PLAN_LIMITS.qualifications)
            throw new Error('Pro lejon deri në 10 kualifikime.');
        if ((changes.education?.length ?? 0) > catalog_1.PLAN_LIMITS.references)
            throw new Error('Pro lejon deri në 5 referenca.');
    }
    const previousMedia = [profile.publicProfile?.photoUrl, profile.publicProfile?.coverUrl];
    await validateProviderLocations(changes.location, changes.serviceAreaCityIds);
    if (changes.categories !== undefined) {
        const categories = uniqueText(changes.categories);
        if (!categories.length || !(await Promise.all(categories.map((id) => (0, domainService_1.findDomainById)(id)))).every(Boolean))
            throw new Error('Kategoria nuk ekziston');
        profile.categories = categories;
    }
    await validateSubcategoryIds(profile.categories, changes.subcategoryIds);
    if (changes.subcategoryIds !== undefined) {
        profile.subcategoryIds = changes.subcategoryIds.map((id) => new mongoose_1.Types.ObjectId(id));
    }
    if (changes.languageSkills !== undefined) {
        profile.languageSkills = await (0, profileDetails_1.validatedLanguageSkills)(changes.languageSkills, profile.languages);
        profile.languages = profile.languageSkills.map(skill => skill.language);
    }
    else if (changes.languages !== undefined) {
        profile.languages = uniqueText(changes.languages);
        profile.languageSkills = (0, profileDetails_1.reconcileLanguageSkills)(profile.languages, profile.languageSkills);
    }
    if (changes.locations !== undefined)
        profile.locations = changes.locations;
    if (changes.serviceAreas !== undefined)
        profile.serviceAreas = changes.serviceAreas;
    if (changes.location !== undefined)
        profile.location = changes.location === null ? undefined : {
            countryId: new mongoose_1.Types.ObjectId(changes.location.countryId), cityId: new mongoose_1.Types.ObjectId(changes.location.cityId),
        };
    if (changes.serviceAreaCityIds !== undefined)
        profile.serviceAreaCityIds = changes.serviceAreaCityIds.map((id) => new mongoose_1.Types.ObjectId(id));
    if (changes.modes !== undefined)
        profile.modes = [...new Set(changes.modes)];
    if (changes.experience !== undefined)
        profile.experience = changes.experience.trim() || undefined;
    if (changes.yearsOfExperience !== undefined) {
        if (changes.yearsOfExperience === null) {
            profile.yearsOfExperience = undefined;
        }
        else {
            const years = Number(changes.yearsOfExperience);
            if (!Number.isFinite(years) || years < 0 || years > 60 || !Number.isInteger(years)) {
                throw new Error('Vitet e përvojës duhet të jenë një numër i plotë 0–60');
            }
            profile.yearsOfExperience = years;
        }
    }
    if (changes.specializations !== undefined) {
        profile.specializations = uniqueText(changes.specializations).slice(0, 30);
    }
    if (changes.socialLinks !== undefined) {
        const normalized = (0, socialLinks_1.normalizeSocialLinks)(changes.socialLinks);
        profile.socialLinks = (0, socialLinks_1.applySocialLinks)(profile.socialLinks, normalized || {});
    }
    if (changes.workExperience !== undefined)
        profile.workExperience = (0, profileDetails_1.validatedExperience)(changes.workExperience);
    if (changes.education !== undefined)
        profile.education = (0, providerCareer_1.normalizeEducation)(changes.education);
    if (changes.certifications !== undefined) {
        profile.certifications = (0, providerCareer_1.normalizeCertifications)(changes.certifications);
    }
    if (changes.qualificationClaims !== undefined)
        profile.qualificationClaims = changes.qualificationClaims;
    if (changes.publicProfile !== undefined) {
        for (const key of ['displayName', 'title', 'shortDescription', 'description', 'photoUrl', 'coverUrl', 'publicEmail', 'publicPhone']) {
            if (changes.publicProfile[key] !== undefined) {
                const value = changes.publicProfile[key];
                if ((key === 'photoUrl' || key === 'coverUrl') && value) {
                    const path = (0, mediaService_1.normalizeUploadPath)(value);
                    if (!path)
                        throw new Error('Fotoja e profilit nuk është e vlefshme');
                    profile.set(`publicProfile.${key}`, path);
                }
                else {
                    profile.set(`publicProfile.${key}`, value);
                }
            }
        }
    }
    // Edits keep the profile's current publication state. Sending a published profile back to review hid all of its
    // services from the public (detail pages returned "not found") while the dashboard still listed them as active,
    // and no admin screen exists to re-approve. Same marketplace rule as service creation: publish now, admins can
    // still suspend through moderation. A suspended profile stays suspended.
    await profile.save();
    if (changes.publicProfile?.photoUrl !== undefined || changes.publicProfile?.coverUrl !== undefined) {
        await (0, mediaService_1.deleteUploads)(previousMedia);
    }
    return profile;
}
async function updateProviderPhoto(uid, id, photoUrl) {
    const path = (0, mediaService_1.normalizeUploadPath)(photoUrl);
    if (!path)
        throw new Error('Rruga e fotos nuk është e vlefshme');
    return updateProviderProfile(uid, id, { publicProfile: { photoUrl: path } });
}
async function updateProviderCover(uid, id, coverUrl) {
    const path = (0, mediaService_1.normalizeUploadPath)(coverUrl);
    if (!path)
        throw new Error('Rruga e fotos nuk është e vlefshme');
    return updateProviderProfile(uid, id, { publicProfile: { coverUrl: path } });
}
/** Back to the default cover. Same ownership check and file clean-up as any profile edit. */
async function removeProviderCover(uid, id) {
    return updateProviderProfile(uid, id, { publicProfile: { coverUrl: '' } });
}
async function moderateProviderProfile(id, reviewerUid, decision, reason) {
    if (!mongoose_1.Types.ObjectId.isValid(id))
        throw new Error('Provider ID i pavlefshëm');
    const reviewer = await (0, businessService_1.userIdForUid)(reviewerUid);
    const profile = await ProviderProfile_1.ProviderProfile.findById(id);
    if (!profile)
        throw new Error('Profili nuk u gjet');
    if (decision === 'approved' && profile.business) {
        const business = await Business_1.Business.findById(profile.business);
        if (!business || business.status !== 'active')
            throw new Error('Biznesi duhet të jetë aktiv');
    }
    const changed = profile.moderation.status !== decision;
    profile.moderation = { status: decision, reviewedAt: new Date(), reviewedBy: reviewer, reason: reason?.trim() || undefined };
    profile.status = decision === 'approved' ? 'published' : 'draft';
    await profile.save();
    if (changed)
        await (0, notificationService_1.notifyUsers)([profile.ownerUser], { type: 'profile:review', title: 'Profili juaj u shqyrtua', body: reason?.trim() || decision, href: '/dashboard', eventKey: `profile:${profile._id}:${profile.updatedAt.toISOString()}`, actorUid: reviewerUid });
    return profile;
}
async function providerProfilesToLegacyExperts(profiles) {
    const ownerIds = [...new Set(profiles.map((profile) => String(profile.ownerUser)))];
    const businessIds = [...new Set(profiles.map((profile) => profile.business && String(profile.business)).filter((value) => Boolean(value)))];
    const categoryIds = [...new Set(profiles.flatMap((profile) => profile.categories))];
    const [users, businesses, domains, cities] = await Promise.all([
        User_1.User.find({ _id: { $in: ownerIds } }).select('uid').lean(),
        Business_1.Business.find({ _id: { $in: businessIds } }).select('publicName').lean(),
        Promise.all(categoryIds.map((id) => (0, domainService_1.findDomainById)(id))),
        City_1.City.find({ _id: { $in: profiles.flatMap((profile) => profile.location ? [profile.location.cityId] : []) } }).select('name.sq').lean(),
    ]);
    const uidById = new Map(users.map((user) => [String(user._id), user.uid]));
    const businessById = new Map(businesses.map((business) => [String(business._id), business.publicName]));
    const categoryLabelById = new Map(domains.filter((domain) => domain !== null).map((domain) => [domain.id, domain.labelSq]));
    const cityNameById = new Map(cities.map((city) => [String(city._id), city.name.sq]));
    return profiles.map((profile) => ({
        id: String(profile._id),
        providerId: String(profile._id),
        name: profile.publicProfile.displayName,
        title: profile.publicProfile.title || '',
        categoryId: profile.categories[0] || '',
        categoryLabel: categoryLabelById.get(profile.categories[0]) || profile.categories[0] || '',
        specialty: profile.publicProfile.shortDescription || '',
        bio: profile.publicProfile.description || '',
        location: (profile.location && cityNameById.get(String(profile.location.cityId))) || profile.locations[0]?.cityName || profile.serviceAreas[0]?.cityName || (profile.modes.includes('online') ? 'Online' : ''),
        licenseVerified: profile.verification.qualification === 'verified',
        languageFrom: profile.languages[0],
        languageTo: profile.languages[1],
        licenseNumber: undefined,
        publicEmail: profile.publicProfile.publicEmail,
        deliveryModes: profile.modes.map((mode) => mode === 'on_site' ? 'physical' : 'online'),
        companyUid: uidById.get(String(profile.ownerUser)) || '', // Legacy API alias, not canonical identity.
        companyName: profile.business ? businessById.get(String(profile.business)) || '' : profile.publicProfile.displayName,
        active: profile.status === 'published' && profile.moderation.status === 'approved',
        createdAt: profile.createdAt,
    }));
}
//# sourceMappingURL=providerProfileService.js.map