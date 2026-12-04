import { comparison, recordFields, regionNames, type Card, type Lawyer } from './oak'

export function recordKey(record: Lawyer) {
  if (record.sourceIdentifier) return JSON.stringify(['id', record.sourceIdentifier])
  if (record.licenseNumber) return JSON.stringify(['license', record.licenseNumber])
  return JSON.stringify([
    'card', record.fullName.toLowerCase(), record.region, record.municipality ?? record.sourceCity?.toLowerCase(),
    record.officeAddress?.toLowerCase(), record.professionalPhones, record.professionalEmails.map(email => email.toLowerCase()).sort(),
    record.registrationStatus?.toLowerCase(),
  ])
}

export function summarize(cards: Card[]) {
  const unique = new Map<string, Lawyer>()
  const groups = new Map<string, number>()
  const issues: Record<string, number> = {}
  let invalidRecords = 0
  let duplicateRecords = 0
  let conflictingIdentifierRecords = 0
  for (const { lawyer, issues: cardIssues } of cards) {
    for (const issue of cardIssues) issues[issue] = (issues[issue] ?? 0) + 1
    if (!lawyer) {
      invalidRecords++
      continue
    }
    const key = recordKey(lawyer)
    const previous = unique.get(key)
    if (previous) {
      duplicateRecords++
      if (recordFields.some(field => field !== 'sourceUrl' && field !== 'collectedAt' &&
          JSON.stringify(previous[field]) !== JSON.stringify(lawyer[field]))) conflictingIdentifierRecords++
      continue
    }
    unique.set(key, lawyer)
    const nameKey = JSON.stringify([comparison(lawyer.fullName), lawyer.region])
    groups.set(nameKey, (groups.get(nameKey) ?? 0) + 1)
  }
  const lawyers = [...unique.values()].sort((a, b) => a.fullName.localeCompare(b.fullName, 'sq') ||
    recordKey(a).localeCompare(recordKey(b)))
  const regionCounts = Object.fromEntries(regionNames.map(region => [region, 0]))
  const missingFields = Object.fromEntries(recordFields.map(field => [field, 0]))
  let unknownRegion = 0
  for (const lawyer of lawyers) {
    if (lawyer.region) regionCounts[lawyer.region]++
    else unknownRegion++
    for (const field of recordFields) {
      const value = lawyer[field]
      if (value === null || (Array.isArray(value) && !value.length)) missingFields[field]++
    }
  }
  return {
    lawyers,
    stats: {
      totalRecordsCollected: cards.length, uniqueLawyers: lawyers.length, duplicateRecords, invalidRecords,
      conflictingIdentifierRecords, possibleDuplicateNameRegionGroups: [...groups.values()].filter(count => count > 1).length,
      missingFields, regionCounts, unknownRegion, validationIssues: issues,
    },
  }
}

function csvCell(value: Lawyer[keyof Lawyer], field: keyof Lawyer) {
  let text = Array.isArray(value) ? value.join('; ') : value ?? ''
  // Keep operator-like spreadsheet values inert. Phone values are validated above.
  if (/^[\s\uFEFF]*[=+\-@]/u.test(text) || field === 'professionalPhones' && text) text = `'${text}`
  return `"${text.replace(/"/gu, '""')}"`
}

export function toCsv(lawyers: Lawyer[]) {
  return [recordFields.join(','), ...lawyers.map(record => recordFields.map(field => csvCell(record[field], field)).join(',')), ''].join('\r\n')
}
