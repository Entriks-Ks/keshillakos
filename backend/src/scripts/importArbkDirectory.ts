import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import mongoose from 'mongoose'
import '../config/loadEnv'
import { LawyerDirectoryEntry } from '../models/LawyerDirectoryEntry'
import { prepareArbkImport } from '../services/lawyerDirectoryService'

/**
 * Imports lawyers, notaries and law firms from the ARBK business register (NACE 6910) into lawyer_directory.
 * Input comes from scripts/arbk-import/convert.py. Rows are upserted by NUI, so reruns never duplicate,
 * and lawyers or notaries already listed under the same name (e.g. from OAK) are skipped.
 */
async function main() {
  const { values } = parseArgs({
    options: { file: { type: 'string' }, apply: { type: 'boolean' } },
  })
  const path = values.file ?? resolve(__dirname, '../../../scripts/arbk-import/output/arbk.json')
  const { entries, duplicateRows } = prepareArbkImport(JSON.parse(await readFile(path, 'utf8')))
  const byProfession = entries.reduce<Record<string, number>>((all, entry) => ({ ...all, [entry.profession]: (all[entry.profession] ?? 0) + 1 }), {})
  const stats = { valid: entries.length, duplicateRows, byProfession }
  if (!values.apply) {
    console.log(JSON.stringify({ dryRun: true, ...stats }))
    return
  }

  const uri = process.env.MONGODB_URI?.trim()
  if (!uri || !/^mongodb(?:\+srv)?:\/\/[^/?]+\/[^/?]+(?:\?.*)?$/u.test(uri)) {
    throw new Error('Configure MONGODB_URI with the intended database name in backend/.env or the terminal environment')
  }
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 5000 })
  try {
    await LawyerDirectoryEntry.createIndexes()
    // People already in the directory from another source (same profession and name) are not added twice.
    const people = entries.filter(entry => entry.profession !== 'law_firm')
    const existing = await LawyerDirectoryEntry.find({
      source: { $ne: 'arbk' }, nameKey: { $in: people.map(entry => entry.nameKey) },
    }).select('profession nameKey').lean()
    const taken = new Set(existing.map(entry => `${entry.profession}:${entry.nameKey}`))
    const fresh = entries.filter(entry => entry.profession === 'law_firm' || !taken.has(`${entry.profession}:${entry.nameKey}`))
    const result = fresh.length ? await LawyerDirectoryEntry.bulkWrite(fresh.map(({ _id, ...fields }) => ({
      updateOne: { filter: { _id }, update: { $set: fields }, upsert: true },
    })), { ordered: false }) : null
    const verified = await LawyerDirectoryEntry.countDocuments({ _id: { $in: fresh.map(entry => entry._id) } })
    console.log(JSON.stringify({
      database: mongoose.connection.name, collection: LawyerDirectoryEntry.collection.name, ...stats,
      skippedAlreadyListed: entries.length - fresh.length,
      inserted: result?.upsertedCount ?? 0, matched: result?.matchedCount ?? 0, updated: result?.modifiedCount ?? 0, verified,
      collectionTotal: await LawyerDirectoryEntry.countDocuments(),
    }))
    if (verified !== fresh.length) throw new Error('Import verification failed')
  } finally {
    await mongoose.disconnect()
  }
}

main().catch(error => {
  const name = error instanceof Error ? error.name : 'UnknownError'
  console.error(name === 'Error' && error instanceof Error ? error.message : `ARBK import failed (${name})`)
  process.exitCode = 1
})
