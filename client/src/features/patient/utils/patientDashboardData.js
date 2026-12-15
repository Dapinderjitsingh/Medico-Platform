/**
 * Normalizes paginated or direct-array responses from `/patients/me/appointments`.
 */
export const parseAppointmentsResponse = (responseData) => {
  const payload = responseData?.data;
  const appointments = Array.isArray(payload?.appointments)
    ? payload.appointments
    : Array.isArray(payload)
      ? payload
      : [];
  const pagination = payload?.pagination ?? responseData?.pagination ?? null;
  const total =
    typeof pagination?.total === 'number' ? pagination.total : appointments.length;

  return { appointments, pagination, total };
};

/**
 * Normalizes direct-array or paginated responses from `/patients/me/prescriptions`.
 */
export const parsePrescriptionsResponse = (responseData) => {
  const payload = responseData?.data;
  const prescriptions = Array.isArray(payload?.prescriptions)
    ? payload.prescriptions
    : Array.isArray(payload)
      ? payload
      : [];
  const pagination = payload?.pagination ?? responseData?.pagination ?? null;
  const total =
    typeof pagination?.total === 'number' ? pagination.total : prescriptions.length;

  return { prescriptions, pagination, total };
};

/**
 * Combines patient dashboard appointment and prescription payloads into view state.
 */
export const buildPatientDashboardData = ({
  pendingData,
  confirmedData,
  completedData,
  prescriptionsData,
} = {}) => {
  const pending = parseAppointmentsResponse(pendingData);
  const confirmed = parseAppointmentsResponse(confirmedData);
  const completed = parseAppointmentsResponse(completedData);
  const prescriptions = parsePrescriptionsResponse(prescriptionsData);

  const appointments = [...confirmed.appointments, ...pending.appointments];
  const stats = {
    upcoming: pending.total + confirmed.total,
    confirmed: confirmed.total,
    completed: completed.total,
    prescriptions: prescriptions.total,
  };

  const unanalyzed = prescriptions.prescriptions.find((p) => p && !p.aiSummary);
  const aiNudge = unanalyzed
    ? {
        prescriptionId: unanalyzed._id,
        doctorName: unanalyzed.doctorId?.name,
      }
    : null;

  return { appointments, stats, aiNudge };
};
