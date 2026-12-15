import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLES } from '../src/lib/constants.js';
import { getDashboardRoute } from '../src/utils/getDashboardRoute.js';

test('returns role-specific dashboard routes for authenticated users', () => {
  assert.equal(getDashboardRoute(ROLES.PATIENT, true), '/dashboard');
  assert.equal(getDashboardRoute(ROLES.DOCTOR, true), '/doctor/dashboard');
  assert.equal(getDashboardRoute(ROLES.ADMIN, true), '/admin/dashboard');
});

test('returns /login when unauthenticated regardless of stale role', () => {
  assert.equal(getDashboardRoute(undefined, false), '/login');
  assert.equal(getDashboardRoute(null, false), '/login');
  assert.equal(getDashboardRoute(ROLES.PATIENT, false), '/login');
  assert.equal(getDashboardRoute(ROLES.DOCTOR, false), '/login');
  assert.equal(getDashboardRoute(ROLES.ADMIN, false), '/login');
});

test('prevents redirect to mismatched dashboard when role is missing or unknown', () => {
  assert.equal(getDashboardRoute(undefined, true), '/login');
  assert.equal(getDashboardRoute('guest', true), '/login');
});
