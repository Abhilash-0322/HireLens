import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, maxlength: 80 },
  passwordHash: { type: String, required: true, select: false },
}, { timestamps: true });

const interviewSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
  interviewId: { type: String, required: true },
  name: { type: String, required: true, maxlength: 80 },
  role: { type: String, required: true, maxlength: 100 },
  question: { type: String, required: true, maxlength: 1000 },
  elapsed: { type: Number, required: true, min: 0 },
  entries: { type: [mongoose.Schema.Types.Mixed], default: [] },
  pins: { type: [mongoose.Schema.Types.Mixed], default: [] },
  evidence: { type: mongoose.Schema.Types.Mixed, default: {} },
  overrides: { type: mongoose.Schema.Types.Mixed, default: {} },
  followup: { type: mongoose.Schema.Types.Mixed, default: null },
}, { timestamps: true });
interviewSchema.index({ owner: 1, interviewId: 1 }, { unique: true });
interviewSchema.index({ owner: 1, updatedAt: -1 });

export const Account = mongoose.models.Account || mongoose.model('Account', accountSchema);
export const Interview = mongoose.models.Interview || mongoose.model('Interview', interviewSchema);

export async function connectDatabase(uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hirelens') {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
  await Promise.all([Account.init(), Interview.init()]);
}
