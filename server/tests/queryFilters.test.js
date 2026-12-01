import test from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../src/utils/ApiError.js';
import { buildQueryFilters } from '../src/utils/buildQueryFilters.js';

const buildDoctorFilters = (query) => buildQueryFilters({
  query,
  allowedFilters: ['specialization'],
});

test('builds numeric fee and rating filters including zero values', () => {
  const { filter } = buildDoctorFilters({
    minFee: '0',
    maxFee: '250',
    minRating: '0',
  });

  assert.deepEqual(filter, {
    consultationFee: { $gte: 0, $lte: 250 },
    'rating.average': { $gte: 0 },
  });
});

test('rejects malformed, negative, and inverted fee ranges', () => {
  for (const query of [
    { minFee: 'NaN' },
    { maxFee: '-1' },
    { minFee: '300', maxFee: '200' },
  ]) {
    assert.throws(() => buildDoctorFilters(query), (error) =>
      error instanceof ApiError && error.statusCode === 400
    );
  }
});

test('rejects ratings above the supported five-star range', () => {
  assert.throws(
    () => buildDoctorFilters({ minRating: '5.1' }),
    (error) => error instanceof ApiError && error.statusCode === 400
  );
});
