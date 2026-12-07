"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.directorySearchKey = directorySearchKey;
exports.prepareDirectoryImport = prepareDirectoryImport;
exports.lawyerDirectoryUnion = lawyerDirectoryUnion;
const node_crypto_1 = require("node:crypto");
const zod_1 = require("zod");
const kosovoLocations_1 = require("../data/kosovoLocations");
const LawyerDirectoryEntry_1 = require("../models/LawyerDirectoryEntry");
const mongoose_1 = require("mongoose");
const Category_1 = require("../models/Category");
const City_1 = require("../models/City");
const Country_1 = require("../models/Country");
const domainService_1 = require("./domainService");
const marketplaceFilters_1 = require("./marketplaceFilters");
function directorySearchKey(text) {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
const cities = new Map(kosovoLocations_1.kosovoLocations.cities.map(([name, en]) => [name, (0, kosovoLocations_1.citySlug)(en)]));
const textOrNull = zod_1.z.string().trim().min(1).max(500).nullable();
const rowSchema = zod_1.z.object({
    fullName: zod_1.z.string().trim().min(1).max(200),
    firstName: textOrNull,
    lastName: textOrNull,
    profession: zod_1.z.literal('lawyer'),
    region: zod_1.z.enum(['Prishtinë', 'Prizren', 'Pejë', 'Gjakovë', 'Gjilan', 'Ferizaj', 'Mitrovicë']),
    municipality: zod_1.z.string().refine(value => cities.has(value)),
    sourceCity: textOrNull,
    officeAddress: textOrNull,
    professionalPhones: zod_1.z.array(zod_1.z.string().regex(/^\+[1-9]\d{7,14}$/u)),
    professionalEmails: zod_1.z.array(zod_1.z.string().min(3).max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/u)),
    licenseNumber: textOrNull,
    registrationStatus: textOrNull,
    sourceIdentifier: textOrNull,
    sourceUrl: zod_1.z.url().refine(value => {
        const url = new URL(value);
        return url.origin === 'https://www.oak-ks.org' && url.pathname === '/avokatet' &&
            !url.username && !url.password && !url.hash && !url.searchParams.get('avokatet');
    }),
    collectedAt: zod_1.z.iso.datetime(),
});
function detailsKey({ collectedAt, sourceUrl, ...details }) {
    return JSON.stringify(details);
}
function prepareDirectoryImport(input) {
    if (!Array.isArray(input) || input.length === 0)
        throw new Error('Expected a nonempty lawyer export');
    const entries = new Map();
    for (const [index, raw] of input.entries()) {
        const result = rowSchema.safeParse(raw);
        if (!result.success) {
            throw new Error(`Invalid export row ${index + 1}: ${result.error.issues.map(issue => issue.path.join('.')).join(', ')}`);
        }
        const row = result.data;
        const slug = cities.get(row.municipality);
        const nameKey = directorySearchKey(row.fullName);
        if (!nameKey)
            throw new Error(`Invalid name at export row ${index + 1}`);
        const identity = row.sourceIdentifier ? ['source', row.sourceIdentifier] :
            row.licenseNumber ? ['license', row.licenseNumber] : ['directory', nameKey, row.region, slug];
        const _id = `oak-${(0, node_crypto_1.createHash)('sha256').update(JSON.stringify(identity)).digest('hex')}`;
        const entry = {
            ...row, _id, nameKey, citySlug: slug, collectedAt: new Date(row.collectedAt), source: 'oak',
            searchText: directorySearchKey([row.fullName, row.region, row.municipality, slug].join(' ')),
        };
        const previous = entries.get(_id);
        if (previous && detailsKey(previous) !== detailsKey(entry)) {
            throw new Error(`Conflicting directory identity at export row ${index + 1}`);
        }
        if (!previous || previous.collectedAt < entry.collectedAt)
            entries.set(_id, entry);
    }
    return { entries: [...entries.values()], duplicateRows: input.length - entries.size };
}
async function lawyerDirectoryUnion(query) {
    if (query.includeDirectory !== 'true' || process.env.LAWYER_DIRECTORY_PUBLIC !== 'true')
        return null;
    const filters = (0, marketplaceFilters_1.marketplaceFilters)(query);
    if (filters.subcategoryId !== 'all' || filters.delivery !== 'all' || filters.language !== 'all' ||
        filters.minRating || filters.verification === 'verified' || query.serviceId)
        return null;
    const legalCategories = ['law', 'legal-services'];
    const categoryId = filters.categoryId;
    if (categoryId !== 'all' && !legalCategories.includes(categoryId)) {
        if (!mongoose_1.Types.ObjectId.isValid(categoryId) || !await Category_1.Category.exists({
            _id: categoryId, portal: domainService_1.DEFAULT_PORTAL, status: 'active',
            $or: [{ stableId: { $in: legalCategories } }, { slug: { $in: legalCategories } }],
        }))
            return null;
    }
    const match = { source: 'oak' };
    if (query.cityId !== undefined) {
        if (typeof query.cityId !== 'string' || !mongoose_1.Types.ObjectId.isValid(query.cityId))
            return null;
        const country = await Country_1.Country.findOne({ slug: 'kosovo', isActive: true }).select('_id').lean();
        if (!country)
            return null;
        const city = await City_1.City.findOne({ _id: query.cityId, countryId: country._id, isActive: true }).select('slug').lean();
        if (!city)
            return null;
        match.citySlug = city.slug;
    }
    const rawQuery = filters.query.trim();
    const normalized = directorySearchKey(rawQuery);
    if (rawQuery && !normalized)
        return null;
    const terms = normalized.split(' ').filter(Boolean);
    const professionTerms = new Set(['lawyer', 'lawyers', 'attorney', 'attorneys', 'legal', 'law',
        'avokat', 'avokate', 'avokatet', 'juridik', 'juridike', 'anwalt', 'anwalte', 'rechtsanwalt', 'rechtsanwalte', 'recht']);
    const searchTerms = terms.filter(term => !professionTerms.has(term));
    if (searchTerms.length)
        match.$and = searchTerms.map(term => ({ searchText: { $regex: term } }));
    const contacts = process.env.LAWYER_DIRECTORY_PUBLIC_CONTACTS === 'true' ? {
        officeAddress: '$officeAddress', professionalPhones: '$professionalPhones', professionalEmails: '$professionalEmails',
    } : {};
    return { $unionWith: { coll: LawyerDirectoryEntry_1.LawyerDirectoryEntry.collection.name, pipeline: [
                { $match: match },
                { $project: {
                        providerType: { $literal: 'individual' },
                        updatedAt: '$collectedAt',
                        directorySortName: '$nameKey',
                        relevance: terms.length ? { $switch: { branches: [
                                    { case: { $eq: ['$nameKey', normalized] }, then: 3 },
                                    { case: { $regexMatch: { input: '$nameKey', regex: normalized } }, then: 2 },
                                ], default: 1 } } : { $literal: 0 },
                        directory: {
                            kind: { $literal: 'directory' }, id: '$_id', fullName: '$fullName', municipality: '$municipality',
                            region: '$region', sourceUrl: '$sourceUrl', ...contacts,
                            licenseNumber: '$licenseNumber', registrationStatus: '$registrationStatus',
                        },
                    } },
            ] } };
}
//# sourceMappingURL=lawyerDirectoryService.js.map