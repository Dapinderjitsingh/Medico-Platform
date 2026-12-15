import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAppointmentsResponse,
  parsePrescriptionsResponse,
  buildPatientDashboardData,
} from '../src/features/patient/utils/patientDashboardData.js';

test('parses paginated appointments response from /patients/me/appointments', () => {
  const response = {
    success: true,
    message: 'Appointments fetched successfully',
    data: {
      appointments: [{ _id: 'a1' }, { _id: 'a2' }],
      pagination: { page: 1, limit: 5, total: 7, totalPages: 2 },
    },
  };

  assert.deepEqual(parseAppointmentsResponse(response), {
    appointments: [{ _id: 'a1' }, { _id: 'a2' }],
    pagination: { page: 1, limit: 5, total: 7, totalPages: 2 },
    total: 7,
  });
});

test('parses direct-array and paginated prescription responses safely', () => {
  const arrayResponse = {
    success: true,
    data: [
      { _id: 'rx1', aiSummary: 'Already analyzed' },
      { _id: 'rx2', doctorId: { name: 'Asha Rao' } },
    ],
  };

  assert.deepEqual(parsePrescriptionsResponse(arrayResponse), {
    prescriptions: arrayResponse.data,
    pagination: null,
    total: 2,
  });

  const paginatedResponse = {
    success: true,
    data: {
      prescriptions: [{ _id: 'rx3' }],
      pagination: { page: 1, limit: 3, total: 9, totalPages: 3 },
    },
  };

  assert.deepEqual(parsePrescriptionsResponse(paginatedResponse), {
    prescriptions: [{ _id: 'rx3' }],
    pagination: { page: 1, limit: 3, total: 9, totalPages: 3 },
    total: 9,
  });
});

test('handles empty, missing, and malformed payloads without throwing', () => {
  for (const bad of [undefined, null, {}, { data: null }, { data: { appointments: null } }]) {
    assert.deepEqual(parseAppointmentsResponse(bad), {
      appointments: [],
      pagination: null,
      total: 0,
    });
    assert.deepEqual(parsePrescriptionsResponse(bad), {
      prescriptions: [],
      pagination: null,
      total: 0,
    });
  }

  assert.deepEqual(buildPatientDashboardData(), {
    appointments: [],
    stats: { upcoming: 0, confirmed: 0, completed: 0, prescriptions: 0 },
    aiNudge: null,
  });
});

test('builds dashboard appointments, counts, and AI nudge from live backend shapes', () => {
  const dashboard = buildPatientDashboardData({
    pendingData: {
      data: {
        appointments: [{ _id: 'p1', status: 'pending' }],
        pagination: { page: 1, limit: 5, total: 2, totalPages: 1 },
      },
    },
    confirmedData: {
      data: {
        appointments: [{ _id: 'c1', status: 'confirmed' }],
        pagination: { page: 1, limit: 5, total: 3, totalPages: 1 },
      },
    },
    completedData: {
      data: {
        appointments: [{ _id: 'd1', status: 'completed' }],
        pagination: { page: 1, limit: 1, total: 4, totalPages: 4 },
      },
    },
    prescriptionsData: {
      data: [
        { _id: 'rx-1', aiSummary: 'Summary exists', doctorId: { name: 'Dr. One' } },
        { _id: 'rx-2', aiSummary: '', doctorId: { name: 'Two' } },
      ],
    },
  });

  assert.deepEqual(dashboard.appointments, [
    { _id: 'c1', status: 'confirmed' },
    { _id: 'p1', status: 'pending' },
  ]);
  assert.deepEqual(dashboard.stats, {
    upcoming: 5,
    confirmed: 3,
    completed: 4,
    prescriptions: 2,
  });
  assert.deepEqual(dashboard.aiNudge, {
    prescriptionId: 'rx-2',
    doctorName: 'Two',
  });
});
