import mongoose from 'mongoose';

const reportAnalysisSchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sourceFileName: { type: String, required: true },
    reportType: { type: String, default: 'Medical Report' },
    summary: { type: String, required: true },
    keyFindings: { type: [String], default: [] },
    abnormalValues: { type: [String], default: [] },
    recommendations: { type: [String], default: [] },
    urgency: { type: String, default: 'routine' },
    disclaimer: { type: String, default: '' },
  },
  { timestamps: true }
);

reportAnalysisSchema.index({ patientId: 1, createdAt: -1 });

const ReportAnalysis = mongoose.model('ReportAnalysis', reportAnalysisSchema);
export default ReportAnalysis;
