import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import mongoose from 'mongoose'
import '../config/loadEnv'
import { LawyerDirectoryEntry } from '../models/LawyerDirectoryEntry'
import { prepareDirectoryImport } from '../services/lawyerDirectoryService'

async function main() {
  const { values } = parseArgs({
    options: { file: { type: 'string' }, apply: { type: 'boolean' } },
  })
  const path = values.file ?? resolve(__dirname, '../../../scripts/lawyer-import/output/lawyers.json')
  const { entries, duplicateRows } = prepareDirectoryImport(JSON.parse(await readFile(path, 'utf8')))
  const stats = { valid: entries.length, duplicateRows, municipalities: new Set(entries.map(entry => entry.citySlug)).size }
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
    const result = await LawyerDirectoryEntry.bulkWrite(entries.map(({ _id, ...fields }) => ({
      updateOne: { filter: { _id }, update: { $set: fields }, upsert: true },
    })), { ordered: false })
    const verified = await LawyerDirectoryEntry.countDocuments({ _id: { $in: entries.map(entry => entry._id) } })
    console.log(JSON.stringify({
      database: mongoose.connection.name, collection: LawyerDirectoryEntry.collection.name, ...stats,
      inserted: result.upsertedCount, matched: result.matchedCount, updated: result.modifiedCount, verified,
      collectionTotal: await LawyerDirectoryEntry.countDocuments(),
    }))
    if (verified !== entries.length) throw new Error('Import verification failed')
  } finally {
    await mongoose.disconnect()
  }
}

main().catch(error => {
  // The driver may attach raw write operations (including contacts) to write errors.
  const name = error instanceof Error ? error.name : 'UnknownError'
  console.error(name === 'Error' && error instanceof Error ? error.message : `Lawyer import failed (${name})`)
  process.exitCode = 1
})
