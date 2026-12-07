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
async function main() {
    const { values } = (0, node_util_1.parseArgs)({
        options: { file: { type: 'string' }, apply: { type: 'boolean' } },
    });
    const path = values.file ?? (0, node_path_1.resolve)(__dirname, '../../../scripts/lawyer-import/output/lawyers.json');
    const { entries, duplicateRows } = (0, lawyerDirectoryService_1.prepareDirectoryImport)(JSON.parse(await (0, promises_1.readFile)(path, 'utf8')));
    const stats = { valid: entries.length, duplicateRows, municipalities: new Set(entries.map(entry => entry.citySlug)).size };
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
        const result = await LawyerDirectoryEntry_1.LawyerDirectoryEntry.bulkWrite(entries.map(({ _id, ...fields }) => ({
            updateOne: { filter: { _id }, update: { $set: fields }, upsert: true },
        })), { ordered: false });
        const verified = await LawyerDirectoryEntry_1.LawyerDirectoryEntry.countDocuments({ _id: { $in: entries.map(entry => entry._id) } });
        console.log(JSON.stringify({
            database: mongoose_1.default.connection.name, collection: LawyerDirectoryEntry_1.LawyerDirectoryEntry.collection.name, ...stats,
            inserted: result.upsertedCount, matched: result.matchedCount, updated: result.modifiedCount, verified,
            collectionTotal: await LawyerDirectoryEntry_1.LawyerDirectoryEntry.countDocuments(),
        }));
        if (verified !== entries.length)
            throw new Error('Import verification failed');
    }
    finally {
        await mongoose_1.default.disconnect();
    }
}
main().catch(error => {
    // The driver may attach raw write operations (including contacts) to write errors.
    const name = error instanceof Error ? error.name : 'UnknownError';
    console.error(name === 'Error' && error instanceof Error ? error.message : `Lawyer import failed (${name})`);
    process.exitCode = 1;
});
//# sourceMappingURL=importLawyerDirectory.js.map