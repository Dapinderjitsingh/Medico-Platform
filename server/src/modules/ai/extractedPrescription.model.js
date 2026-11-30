import mongoose from 'mongoose';

const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    dosage: String,
    frequency: String,
    duration: String,
    instructions: String,
  },
  { _id: false }
);

const extractedPrescriptionSchema = new mongoose.Schema(
  {
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sourceFileName: { type: String, required: true },
    reportType: { type: String, default: 'Medical Report' },
    diagnosis: { type: String, default: '' },
    medicines: { type: [medicineSchema], default: [] },
    tests: { type: [String], default: [] },
    advice: { type: String, default: '' },
    reviewStatus: { type: String, enum: ['pending'], default: 'pending' },
  },
  { timestamps: true }
);

extractedPrescriptionSchema.index({ patientId: 1, createdAt: -1 });

const ExtractedPrescription = mongoose.model('ExtractedPrescription', extractedPrescriptionSchema);
export default ExtractedPrescription;
