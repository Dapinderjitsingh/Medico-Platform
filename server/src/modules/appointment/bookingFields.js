export const bookingFields = (paymentData, createdAt = new Date()) => ({
  status: paymentData ? 'confirmed' : 'pending',
  ...(paymentData && {
    confirmedAt: createdAt,
    doctorEmailStatus: 'pending',
    patientDecisionEmailStatus: 'pending',
  }),
});