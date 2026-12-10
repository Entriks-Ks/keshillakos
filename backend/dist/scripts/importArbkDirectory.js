"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const node_util_1 = require("node:util");
const mongoose_1 = __importDefault(require("mongoose"));
require("../config/loadEnv");
const LawyerDirectoryEntry_1 = require("../models/LawyerDirectoryEntry");
const lawyerDirectoryService_1 = require("../services/lawyerDirectoryService");
/**
 * Imports lawyers, notaries and law firms from the ARBK business register (NACE 6910) into lawyer_directory.
 * Input comes from scripts/arbk-import/convert.py. Rows are upserted by NUI, so reruns never duplicate,
 * and lawyers or notaries already listed under the same name (e.g. from OAK) are skipped.
 */
async function main() {
    const { values } = (0, node_util_1.parseArgs)({
        options: { file: { type: 'string' }, apply: { type: 'boolean' } },
    });
    const path = values.file ?? (0, node_path_1.resolve)(__dirname, '../../../scripts/arbk-import/output/arbk.json');
    const { entries, duplicateRows } = (0, lawyerDirectoryService_1.prepareArbkImport)(JSON.parse(await (0, promises_1.readFile)(path, 'utf8')));
    const byProfession = entries.reduce((all, entry) => ({ ...all, [entry.profession]: (all[entry.profession] ?? 0) + 1 }), {});
    const stats = { valid: entries.length, duplicateRows, byProfession };
    if (!values.apply) {
        console.log(JSON.stringify({ dryRun: true, ...stats }));
        return;
    }
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri || !/^mongodb(?:\+srv)?:\/\/[^/?]+\/[^/?]+(?:\?.*)?$/u.test(uri)) {
        throw new Error('Configure MONGODB_URI with the intended database name in backend/.env or the terminal environment');
    }
    await mongoose_1.default.connect(uri, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 5000 });
    try {
        await LawyerDirectoryEntry_1.LawyerDirectoryEntry.createIndexes();
        // People already in the directory from another source (same profession and name) are not added twice.
        const people = entries.filter(entry => entry.profession !== 'law_firm');
        const existing = await LawyerDirectoryEntry_1.LawyerDirectoryEntry.find({
            source: { $ne: 'arbk' }, nameKey: { $in: people.map(entry => entry.nameKey) },
        }).select('profession nameKey').lean();
        const taken = new Set(existing.map(entry => `${entry.profession}:${entry.nameKey}`));
        const fresh = entries.filter(entry => entry.profession === 'law_firm' || !taken.has(`${entry.profession}:${entry.nameKey}`));
        const result = fresh.length ? await LawyerDirectoryEntry_1.LawyerDirectoryEntry.bulkWrite(fresh.map(({ _id, ...fields }) => ({
            updateOne: { filter: { _id }, update: { $set: fields }, upsert: true },
        })), { ordered: false }) : null;
        const verified = await LawyerDirectoryEntry_1.LawyerDirectoryEntry.countDocuments({ _id: { $in: fresh.map(entry => entry._id) } });
        console.log(JSON.stringify({
            database: mongoose_1.default.connection.name, collection: LawyerDirectoryEntry_1.LawyerDirectoryEntry.collection.name, ...stats,
            skippedAlreadyListed: entries.length - fresh.length,
            inserted: result?.upsertedCount ?? 0, matched: result?.matchedCount ?? 0, updated: result?.modifiedCount ?? 0, verified,
            collectionTotal: await LawyerDirectoryEntry_1.LawyerDirectoryEntry.countDocuments(),
        }));
        if (verified !== fresh.length)
            throw new Error('Import verification failed');
    }
    finally {
        await mongoose_1.default.disconnect();
    }
}
main().catch(error => {
    const name = error instanceof Error ? error.name : 'UnknownError';
    console.error(name === 'Error' && error instanceof Error ? error.message : `ARBK import failed (${name})`);
    process.exitCode = 1;
});
//# sourceMappingURL=importArbkDirectory.js.map