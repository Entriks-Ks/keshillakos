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
exports.EmailVerificationCode = exports.emailVerificationCodeSchema = void 0;
const mongoose_1 = __importStar(require("mongoose"));
exports.emailVerificationCodeSchema = new mongoose_1.Schema({
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    uid: { type: String, required: true, index: true },
    codeHash: { type: String, required: true },
    codeId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, required: true, default: 0, min: 0 },
    lastSentAt: { type: Date, default: null },
    consumedAt: { type: Date, default: null },
    sendWindowStartedAt: { type: Date, required: true },
    sendsInWindow: { type: Number, required: true, default: 0, min: 0 },
    purgeAt: { type: Date, required: true },
}, { timestamps: true });
exports.emailVerificationCodeSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
exports.EmailVerificationCode = mongoose_1.default.model('EmailVerificationCode', exports.emailVerificationCodeSchema);
//# sourceMappingURL=EmailVerificationCode.js.map