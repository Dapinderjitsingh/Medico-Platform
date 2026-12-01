import test from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../src/utils/ApiError.js';
import { ensureAccountActive } from '../src/modules/auth/authPolicy.js';

test('allows an active account to continue authentication', () => {
  assert.doesNotThrow(() => ensureAccountActive({ isActive: true }));
});

test('blocks suspended accounts from refreshing or logging in', () => {
  assert.throws(
    () => ensureAccountActive({ isActive: false }),
    (error) => error instanceof ApiError
      && error.statusCode === 403
      && error.message === 'Account suspended. Contact support.'
  );
});
