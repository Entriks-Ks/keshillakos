"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.LawyerDirectoryEntry = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const schema = new mongoose_1.Schema({
    _id: { type: String, required: true },
    fullName: { type: String, required: true },
    firstName: String,
    lastName: String,
    profession: { type: String, required: true, enum: ['lawyer', 'notary', 'law_firm'] },
    region: { type: String, required: true },
    municipality: { type: String, required: true },
    citySlug: { type: String, required: true },
    sourceCity: String,
    officeAddress: String,
    professionalPhones: [String],
    professionalEmails: [String],
    licenseNumber: String,
    registrationStatus: String,
    sourceIdentifier: String,
    source: { type: String, required: true, enum: ['oak', 'arbk'] },
    /** ARBK business register fields (source 'arbk'). */
    legalName: String,
    legalForm: String,
    nui: String,
    registeredAt: String,
    sourceUrl: { type: String, required: true },
    collectedAt: { type: Date, required: true },
    searchText: { type: String, required: true },
    nameKey: { type: String, required: true },
}, { collection: 'lawyer_directory', autoCreate: false, autoIndex: false, versionKey: false });
schema.index({ nameKey: 1, _id: 1 });
exports.LawyerDirectoryEntry = mongoose_1.default.model('LawyerDirectoryEntry', schema);
//# sourceMappingURL=LawyerDirectoryEntry.js.map