import assert from 'node:assert/strict'
import { test } from 'node:test'
import mongoose from 'mongoose'
import { directorySearchKey, lawyerDirectoryUnion, prepareArbkImport, prepareDirectoryImport } from '../src/services/lawyerDirectoryService'
import { marketplaceOrder, providerDirectoryPipeline } from '../src/services/marketplaceQuery'
import { Country } from '../src/models/Country'
import { City } from '../src/models/City'

const example = {
  fullName: 'Elirë Çeliku',
  firstName: 'Elirë',
  lastName: 'Çeliku',
  profession: 'lawyer',
  region: 'Pejë',
  municipality: 'Pejë',
  sourceCity: 'Pejë',
  officeAddress: null,
  professionalPhones: ['+38344123456'],
  professionalEmails: ['office@example.test'],
  licenseNumber: null,
  registrationStatus: null,
  sourceIdentifier: null,
  sourceUrl: 'https://www.oak-ks.org/avokatet?avokatet=&regjioni=Pej',
  collectedAt: '2026-12-04T07:43:00.000Z',
}

test('maps the canonical city and preserves spelling, attribution and contacts', () => {
  const { entries: [record] } = prepareDirectoryImport([example])
  assert.equal(record.fullName, example.fullName)
  assert.equal(record.citySlug, 'peja')
  assert.equal(record.sourceUrl, example.sourceUrl)
  assert.deepEqual(record.professionalPhones, example.professionalPhones)
  assert.deepEqual(record.professionalEmails, example.professionalEmails)
  assert.equal(directorySearchKey('ÇELIKU Pejë'), 'celiku peje')
  assert.equal(record.searchText, 'elire celiku peje peje peja')
})

test('keys are stable across reimports and shared contact details do not merge two lawyers', () => {
  const later = { ...example, collectedAt: '2026-12-05T07:43:00.000Z' }
  assert.equal(prepareDirectoryImport([example]).entries[0]._id, prepareDirectoryImport([later]).entries[0]._id)
  const other = { ...example, fullName: 'Hana Shembulli', firstName: 'Hana', lastName: 'Shembulli' }
  const result = prepareDirectoryImport([example, later, other])
  assert.equal(result.duplicateRows, 1)
  assert.equal(result.entries.length, 2)
  assert.equal(result.entries[0].collectedAt.toISOString(), later.collectedAt)
})

test('rejects ambiguous identities, unknown municipalities, and non-OAK sources before writes', () => {
  assert.throws(() => prepareDirectoryImport([example, { ...example, officeAddress: 'Other office' }]), /Conflicting/)
  assert.throws(() => prepareDirectoryImport([{ ...example, municipality: 'Unknown' }]), /municipality/)
  assert.throws(() => prepareDirectoryImport([{ ...example, sourceUrl: 'https://example.test/avokatet' }]), /sourceUrl/)
})

const arbkExample = {
  profession: 'notary', fullName: 'Hana Shembulli', legalName: 'NOTER Hana Shembulli', legalForm: 'B.I.', nui: '811000001',
  region: 'Prishtinë', municipality: 'Lipjan', sourceCity: 'Lipjan', officeAddress: 'Rr. Shembull 1, Lipjan',
  professionalPhones: ['+38344123456'], professionalEmails: ['noter@example.test'], registrationStatus: 'Regjistruar',
  registeredAt: '2020-01-01', sourceUrl: 'https://arbk.org/biz/noter-hana-shembulli/', collectedAt: '2026-12-10T08:00:00.000Z',
}

test('ARBK rows key on NUI, collapse repeats and reject foreign sources', () => {
  const { entries, duplicateRows } = prepareArbkImport([arbkExample, { ...arbkExample, collectedAt: '2026-12-11T08:00:00.000Z' }])
  assert.equal(duplicateRows, 1)
  assert.equal(entries[0].source, 'arbk')
  assert.match(entries[0]._id, /^arbk-[a-f0-9]{64}$/)
  assert.equal(entries[0].citySlug, 'lipjan')
  assert.ok(entries[0].searchText.includes('noter'))
  const firm = prepareArbkImport([{ ...arbkExample, profession: 'law_firm', nui: '811000002', fullName: 'Shembull Law SH.P.K.' }])
  assert.notEqual(firm.entries[0]._id, entries[0]._id)
  assert.throws(() => prepareArbkImport([{ ...arbkExample, sourceUrl: 'https://example.test/biz/x' }]), /sourceUrl/)
  assert.throws(() => prepareArbkImport([{ ...arbkExample, profession: 'judge' }]), /profession/)
})

test('notary search terms filter the directory to notaries', async t => {
  const flag = process.env.LAWYER_DIRECTORY_PUBLIC
  process.env.LAWYER_DIRECTORY_PUBLIC = 'true'
  t.after(() => { if (flag === undefined) delete process.env.LAWYER_DIRECTORY_PUBLIC; else process.env.LAWYER_DIRECTORY_PUBLIC = flag })
  const stage = await lawyerDirectoryUnion({ includeDirectory: 'true', q: 'noter Lipjan' })
  assert.ok(stage && typeof stage.$unionWith !== 'string')
  assert.deepEqual(stage.$unionWith.pipeline?.[0], {
    $match: { source: { $in: ['oak', 'arbk'] }, profession: 'notary', $and: [{ searchText: { $regex: 'lipjan' } }] },
  })
})

test('the profession filter narrows experts but keeps law firms', async t => {
  const flag = process.env.LAWYER_DIRECTORY_PUBLIC
  process.env.LAWYER_DIRECTORY_PUBLIC = 'true'
  t.after(() => { if (flag === undefined) delete process.env.LAWYER_DIRECTORY_PUBLIC; else process.env.LAWYER_DIRECTORY_PUBLIC = flag })
  for (const profession of ['lawyer', 'notary']) {
    const stage = await lawyerDirectoryUnion({ includeDirectory: 'true', profession })
    assert.ok(stage && typeof stage.$unionWith !== 'string')
    assert.deepEqual(stage.$unionWith.pipeline?.[0], {
      $match: { source: { $in: ['oak', 'arbk'] }, profession: { $in: [profession, 'law_firm'] } },
    })
  }
  const any = await lawyerDirectoryUnion({ includeDirectory: 'true', profession: 'judge' })
  assert.ok(any && typeof any.$unionWith !== 'string')
  assert.deepEqual(any.$unionWith.pipeline?.[0], { $match: { source: { $in: ['oak', 'arbk'] } } })
})

test('directory inclusion is opt-in and limits filters and public fields to applicable information', async t => {
  const publicFlag = process.env.LAWYER_DIRECTORY_PUBLIC
  const contactsFlag = process.env.LAWYER_DIRECTORY_PUBLIC_CONTACTS
  t.after(() => {
    if (publicFlag === undefined) delete process.env.LAWYER_DIRECTORY_PUBLIC
    else process.env.LAWYER_DIRECTORY_PUBLIC = publicFlag
    if (contactsFlag === undefined) delete process.env.LAWYER_DIRECTORY_PUBLIC_CONTACTS
    else process.env.LAWYER_DIRECTORY_PUBLIC_CONTACTS = contactsFlag
  })
  const query = { includeDirectory: 'true', tab: 'experts' }
  process.env.LAWYER_DIRECTORY_PUBLIC = 'false'
  assert.equal(await lawyerDirectoryUnion(query), null)
  process.env.LAWYER_DIRECTORY_PUBLIC = 'true'
  process.env.LAWYER_DIRECTORY_PUBLIC_CONTACTS = 'false'
  assert.equal(await lawyerDirectoryUnion({ tab: 'experts' }), null)
  for (const filter of [
    { categoryId: 'tax-accounting' }, { subcategoryId: 'family-law' }, { verification: 'verified' },
    { minRating: '4' }, { delivery: 'physical' }, { language: 'sq' },
  ]) assert.equal(await lawyerDirectoryUnion({ ...query, ...filter }), null)
  const stage = await lawyerDirectoryUnion({ ...query, q: 'Lawyer Çeliku Pejë', categoryId: 'legal-services' })
  assert.ok(stage && typeof stage.$unionWith !== 'string')
  assert.equal(stage.$unionWith.coll, 'lawyer_directory')
  assert.deepEqual(stage.$unionWith.pipeline?.[0], {
    $match: { source: { $in: ['oak', 'arbk'] }, $and: [{ searchText: { $regex: 'celiku' } }, { searchText: { $regex: 'peje' } }] },
  })
  assert.ok(!JSON.stringify(stage).includes('professionalEmails'))
  const countryId = new mongoose.Types.ObjectId()
  const cityId = new mongoose.Types.ObjectId().toHexString()
  t.mock.method(Country, 'findOne', () => ({ select: () => ({ lean: async () => ({ _id: countryId }) }) }))
  const cityLookup = t.mock.method(City, 'findOne', () => ({ select: () => ({ lean: async () => ({ slug: 'peja' }) }) }))
  const cityStage = await lawyerDirectoryUnion({ ...query, cityId })
  assert.deepEqual(cityLookup.mock.calls[0].arguments[0], { _id: cityId, countryId, isActive: true })
  assert.ok(cityStage && typeof cityStage.$unionWith !== 'string')
  assert.deepEqual(cityStage.$unionWith.pipeline?.[0], { $match: { source: { $in: ['oak', 'arbk'] }, citySlug: 'peja' } })
  process.env.LAWYER_DIRECTORY_PUBLIC_CONTACTS = 'true'
  assert.ok(JSON.stringify(await lawyerDirectoryUnion(query)).includes('professionalEmails'))
  assert.ok(!providerDirectoryPipeline(query, false).some(stage => '$sort' in stage))
})

test('MongoDB sorts and pages the combined stream with no collection writes', {
  skip: process.env.LAWYER_DIRECTORY_TEST_URI ? false : 'Set LAWYER_DIRECTORY_TEST_URI for the MongoDB query test',
}, async t => {
  const flag = process.env.LAWYER_DIRECTORY_PUBLIC
  process.env.LAWYER_DIRECTORY_PUBLIC = 'true'
  t.after(() => {
    if (flag === undefined) delete process.env.LAWYER_DIRECTORY_PUBLIC
    else process.env.LAWYER_DIRECTORY_PUBLIC = flag
  })
  const query = { tab: 'experts', includeDirectory: 'true', sort: 'newest' }
  const union = await lawyerDirectoryUnion(query)
  assert.ok(union && typeof union.$unionWith !== 'string')
  const { entries } = prepareDirectoryImport([
    example,
    { ...example, fullName: 'Hana Shembulli', collectedAt: '2026-12-04T09:00:00.000Z' },
  ])
  const registered = [
    { _id: new mongoose.Types.ObjectId(), providerType: 'individual', name: 'Registered A', updatedAt: new Date('2026-12-04T08:00:00Z'), ratingAverage: 4, ratingCount: 1 },
    { _id: new mongoose.Types.ObjectId(), providerType: 'individual', name: 'Registered B', updatedAt: new Date('2026-12-04T06:00:00Z'), ratingAverage: 5, ratingCount: 2 },
    { _id: new mongoose.Types.ObjectId(), providerType: 'business', name: 'Company', updatedAt: new Date('2026-12-04T10:00:00Z') },
  ]
  const mixed = [
    { $documents: registered },
    { $unionWith: { pipeline: [{ $documents: entries }, ...(union.$unionWith.pipeline ?? [])] } },
  ]
  const client = new mongoose.mongo.MongoClient(process.env.LAWYER_DIRECTORY_TEST_URI!, { serverSelectionTimeoutMS: 3000 })
  try {
    const db = client.db()
    const counts = await db.aggregate([...mixed, { $group: { _id: '$providerType', total: { $sum: 1 } } }]).toArray()
    assert.deepEqual(Object.fromEntries(counts.map(row => [row._id, row.total])), { individual: 4, business: 1 })
    const experts = [...mixed, { $match: { providerType: 'individual' } }]
    const list = (sort: string, skip: number) => db.aggregate([
      ...experts, marketplaceOrder({ ...query, sort }, true, true), { $skip: skip }, { $limit: 2 },
    ]).toArray()
    const newestFirst = await list('newest', 0)
    const newestSecond = await list('newest', 2)
    assert.deepEqual(newestFirst.map(row => row.directory?.fullName ?? row.name), ['Hana Shembulli', 'Registered A'])
    assert.deepEqual(newestSecond.map(row => row.directory?.fullName ?? row.name), ['Elirë Çeliku', 'Registered B'])
    const rated = await list('rating', 0)
    assert.deepEqual(rated.map(row => row.name), ['Registered B', 'Registered A'])
    assert.equal(newestFirst[0].directory.kind, 'directory')
    assert.ok(!('uid' in newestFirst[0].directory) && !('ratingCount' in newestFirst[0].directory))
  } finally {
    await client.close()
  }
})
