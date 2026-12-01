import ApiError from '../../utils/ApiError.js';

export const ensureAccountActive = (user) => {
  if (!user.isActive) throw new ApiError(403, 'Account suspended. Contact support.');
};
