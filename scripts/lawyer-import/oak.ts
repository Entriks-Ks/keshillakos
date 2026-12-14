import { load } from 'cheerio'

export const directory = 'https://www.oak-ks.org/avokatet'
export const regions = {
  'Prishtinë': 'Prishtin', Prizren: 'Prizren', 'Pejë': 'Pej',
  'Gjakovë': 'Gjakov', Gjilan: 'Gjilan', Ferizaj: 'Ferizaj', 'Mitrovicë': 'Mitrovic',
} as const
export type Region = keyof typeof regions
export const regionNames = Object.keys(regions) as Region[]

export function regionUrl(region: Region) {
  const url = new URL(directory)
  url.searchParams.set('avokatet', '')
  url.searchParams.set('regjioni', regions[region])
  return url.href
}

export function directoryUrl(href: string, base = directory) {
  const url = new URL(href, base)
  if (url.origin !== new URL(directory).origin || url.pathname !== '/avokatet' ||
      url.username || url.password || url.port || url.hash) return null
  return url
}

export function clean(value: string | undefined) {
  const normalized = value?.normalize('NFC').replace(/\s+/gu, ' ').trim()
  return normalized && !/^(?:[-–—.]+|n\/?a|null)$/iu.test(normalized) ? normalized : null
}

export function comparison(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

// Canonical spellings follow the Kosovo section of the application location seed.
const municipalities = [
  ...regionNames, 'Deçan', 'Gllogoc', 'Dragash', 'Istog', 'Kaçanik', 'Klinë', 'Fushë Kosovë',
  'Kamenicë', 'Leposaviq', 'Lipjan', 'Novobërdë', 'Obiliq', 'Rahovec', 'Podujevë', 'Skënderaj',
  'Shtime', 'Shtërpcë', 'Suharekë', 'Viti', 'Vushtrri', 'Zubin Potok', 'Zveçan', 'Malishevë',
  'Junik', 'Mamushë', 'Hani i Elezit', 'Graçanicë', 'Ranillug', 'Partesh', 'Kllokot', 'Mitrovicë e Veriut',
] as const
const cityByName = new Map<string, string>(municipalities.map(city => [comparison(city), city]))
for (const [alias, city] of Object.entries({
  Pristina: 'Prishtinë', Prishtina: 'Prishtinë', Peja: 'Pejë', Gjakova: 'Gjakovë',
  Mitrovica: 'Mitrovicë', Deqan: 'Deçan', Klina: 'Klinë', Drenas: 'Gllogoc',
  Therandë: 'Suharekë', Suhareka: 'Suharekë', Podujeva: 'Podujevë', Kamenica: 'Kamenicë',
  Malisheva: 'Malishevë', Mamusha: 'Mamushë', Novoberda: 'Novobërdë', Ranillugu: 'Ranillug',
})) cityByName.set(comparison(alias), city)

export const recordFields = [
  'fullName', 'firstName', 'lastName', 'profession', 'region', 'municipality', 'sourceCity',
  'officeAddress', 'professionalPhones', 'professionalEmails', 'licenseNumber', 'registrationStatus',
  'sourceIdentifier', 'sourceUrl', 'collectedAt',
] as const
export type Lawyer = {
  fullName: string
  firstName: string | null
  lastName: string | null
  profession: 'lawyer'
  region: Region | null
  municipality: string | null
  sourceCity: string | null
  officeAddress: string | null
  professionalPhones: string[]
  professionalEmails: string[]
  licenseNumber: string | null
  registrationStatus: string | null
  sourceIdentifier: string | null
  sourceUrl: string
  collectedAt: string
}
export type Card = {
  lawyer: Lawyer | null
  issues: Array<'missingFullName' | 'unknownRegion' | 'unmappedCity' | 'invalidPhone' | 'invalidEmail'>
}

function normalizePhones(value: string | null) {
  const phones = new Set<string>()
  let invalid = false
  for (const part of value?.split(/\s+-\s+|[,;\n]|\s*\/\s*(?=(?:\+|00|0)\d{2})/u) ?? []) {
    const token = part.trim()
    if (!token) continue
    if (!/^[+\d ()./-]+$/u.test(token)) {
      invalid = true
      continue
    }
    const digits = token.replace(/\D/gu, '')
    const local = digits.replace(/^(?:00383|383)0?|^0/u, '')
    if (/^(?:(?:2[89]|3[89]|4[3-9])\d{6}|(?:280|290|390)\d{6})$/u.test(local) &&
        /^(?:\+383|00383|383|0)/u.test(token)) phones.add(`+383${local}`)
    else if (/^(?:\+|00)[1-9]\d{7,14}$/u.test(token.replace(/[ ()./-]/gu, '')) &&
        !/^(?:\+383|00383)/u.test(token)) phones.add(`+${digits.replace(/^00/u, '')}`)
    else invalid = true
  }
  return { values: [...phones].sort(), invalid }
}

function normalizeEmails(value: string | null) {
  const emails = new Set<string>()
  let invalid = false
  for (const token of value?.split(/[\s,;]+/u).filter(Boolean) ?? []) {
    const match = /^([a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*)@((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})$/iu.exec(token)
    if (match && match[1].length <= 64 && token.length <= 254) emails.add(`${match[1]}@${match[2].toLowerCase()}`)
    else invalid = true
  }
  return { values: [...emails].sort(), invalid }
}

export function parseDirectory(html: string, sourceUrl: string, collectedAt: string) {
  const $ = load(html)
  const list = $('#lawyer-list-custom')
  if (list.length !== 1) throw new Error('Expected one OAK lawyer list')
  const cards: Card[] = list.find('.bb').toArray().map(element => {
    const card = $(element)
    const issues: Card['issues'] = []
    const fullName = clean(card.children('h5').first().text())
    if (!fullName) return { lawyer: null, issues: ['missingFullName'] }
    const fields = new Map<string, string | null>()
    card.children('p').each((_, row) => {
      const label = $(row).children('strong').first()
      if (label.length) fields.set(comparison(label.text()), clean($(row).clone().children('strong').remove().end().text()))
    })
    const field = (...labels: string[]) => labels.map(label => fields.get(label)).find(Boolean) ?? null
    const sourceRegion = field('regjioni', 'regioni')
    const region = regionNames.find(name => sourceRegion && comparison(name) === comparison(sourceRegion)) ?? null
    if (!region) issues.push('unknownRegion')
    const sourceCity = field('qyteti', 'komuna')
    const municipality = sourceCity ? cityByName.get(comparison(sourceCity)) ?? null : null
    if (sourceCity && !municipality) issues.push('unmappedCity')
    const phones = normalizePhones(clean([field('mob', 'mobil'), field('tel', 'telefoni')].filter(Boolean).join('; ')))
    const emails = normalizeEmails(field('e mail', 'email'))
    if (phones.invalid) issues.push('invalidPhone')
    if (emails.invalid) issues.push('invalidEmail')
    const splitName = /^(\p{L}[\p{L}\p{M}'’-]*) (\p{L}[\p{L}\p{M}'’-]*)$/u.exec(fullName)
    return {
      issues,
      lawyer: {
        fullName, firstName: splitName?.[1] ?? null, lastName: splitName?.[2] ?? null,
        profession: 'lawyer', region, municipality, sourceCity, officeAddress: field('adresa'),
        professionalPhones: phones.values, professionalEmails: emails.values,
        licenseNumber: field('numri i licences', 'nr i licences', 'nr licences'),
        registrationStatus: field('statusi i regjistrimit', 'statusi'),
        sourceIdentifier: clean(card.attr('data-lawyer-id')) ?? field('id e avokatit'),
        sourceUrl, collectedAt,
      },
    }
  })
  if (!cards.length) throw new Error('OAK lawyer list contains no recognizable cards')
  const current = new URL(sourceUrl)
  const currentOffset = offset(current)
  const filter = current.searchParams.get('regjioni')
  const links = new Map<number, string>()
  list.find('a[href]').each((_, element) => {
    const href = $(element).attr('href')!
    let url: URL | null
    try { url = directoryUrl(href, sourceUrl) } catch { return }
    if (!url?.searchParams.has('page')) return
    const linkedFilter = url.searchParams.get('regjioni')
    if (linkedFilter && linkedFilter !== filter) return
    if (filter && !linkedFilter) {
      url.searchParams.set('regjioni', filter)
      url.searchParams.set('avokatet', '')
    }
    const value = offset(url)
    if (value > currentOffset) links.set(value, url.href)
  })
  const orderedOffsets = [...links.keys()].sort((a, b) => a - b)
  const next = orderedOffsets[0]
  const last = orderedOffsets.at(-1)
  return { cards, nextUrl: next === undefined ? null : links.get(next)!, lastUrl: last === undefined ? null : links.get(last)! }
}

export function offset(url: URL) {
  const match = /^\/?(\d+)$/u.exec(url.searchParams.get('page') ?? '')
  return match ? Number(match[1]) : 0
}
