import { escapeRegex } from './escapeRegex.js';
import ApiError from './ApiError.js';

const parseNonNegativeNumber = (field, value) => {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, `${field} must be a non-negative number`);
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new ApiError(400, `${field} must be a non-negative number`);
  }
  return parsed;
};

export const buildQueryFilters = ({
  query = {},
  searchFields = [],
  allowedFilters = [],
  allowedSortFields = [],
  defaultSort = { createdAt: -1 },
  defaultLimit = 10,
  maxLimit = 50,
}) => {
  const filter = {};

  // Text search across searchFields
  if (query.search && searchFields.length) {
    const safeSearch = escapeRegex(query.search);
    filter.$or = searchFields.map((field) => ({
      [field]: { $regex: safeSearch, $options: 'i' },
    }));
  }

  // Allowed exact-match filters
  for (const field of allowedFilters) {
    if (query[field] !== undefined && query[field] !== '') {
      filter[field] = query[field];
    }
  }

  // Range filters (minFee, maxFee → consultationFee)
  const minFee = parseNonNegativeNumber('minFee', query.minFee);
  const maxFee = parseNonNegativeNumber('maxFee', query.maxFee);
  if (minFee !== undefined && maxFee !== undefined && minFee > maxFee) {
    throw new ApiError(400, 'minFee must not exceed maxFee');
  }
  if (minFee !== undefined || maxFee !== undefined) {
    filter.consultationFee = {};
    if (minFee !== undefined) filter.consultationFee.$gte = minFee;
    if (maxFee !== undefined) filter.consultationFee.$lte = maxFee;
  }

  const minRating = parseNonNegativeNumber('minRating', query.minRating);
  if (minRating !== undefined) {
    if (minRating > 5) throw new ApiError(400, 'minRating must not exceed 5');
    filter['rating.average'] = { $gte: minRating };
  }

  // Sort: ?sortBy=rating.average|-1
  let sort = defaultSort;
  if (query.sortBy) {
    const [field, dir] = query.sortBy.split('|');
    if (allowedSortFields.includes(field)) {
      sort = { [field]: dir === '-1' ? -1 : 1 };
    }
  }

  // Pagination
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit) || defaultLimit));
  const skip = (page - 1) * limit;

  return { filter, sort, skip, limit, page };
};
