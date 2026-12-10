import mongoose, { Schema } from 'mongoose'

const schema = new Schema({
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
}, { collection: 'lawyer_directory', autoCreate: false, autoIndex: false, versionKey: false })

schema.index({ nameKey: 1, _id: 1 })

export const LawyerDirectoryEntry = mongoose.model('LawyerDirectoryEntry', schema)
