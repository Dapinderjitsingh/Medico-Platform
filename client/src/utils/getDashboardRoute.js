import { ROLES } from '../lib/constants.js';

/**
 * Resolves the role-appropriate dashboard route, falling back to `/login`
 * when unauthenticated or when the role has no matching dashboard.
 */
export const getDashboardRoute = (role, isAuthenticated = Boolean(role)) => {
  if (!isAuthenticated) return '/login';
  if (role === ROLES.PATIENT) return '/dashboard';
  if (role === ROLES.DOCTOR) return '/doctor/dashboard';
  if (role === ROLES.ADMIN) return '/admin/dashboard';
  return '/login';
};
