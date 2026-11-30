import mongoose from 'mongoose';

const paymentAttemptSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    slotId: { type: mongoose.Schema.Types.ObjectId, ref: 'Slot', required: true },
    type: { type: String, enum: ['in-person', 'video'], required: true },
    amount: { type: Number, required: true },
    currency: { type: String, required: true },
    paymentId: String,
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
    status: { type: String, enum: ['created', 'paid'], default: 'created' },
  },
  { timestamps: true }
);

const PaymentAttempt = mongoose.model('PaymentAttempt', paymentAttemptSchema);
export default PaymentAttempt;