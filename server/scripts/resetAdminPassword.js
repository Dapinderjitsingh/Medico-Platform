import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import User from '../src/modules/user/user.model.js';
import { escapeRegex } from '../src/utils/escapeRegex.js';

dotenv.config({
  path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env'),
});

class ResetError extends Error {}

const resetAdminPassword = async () => {
  if (!process.argv.includes('--confirm')) {
    throw new ResetError('Confirmation required. Run with --confirm to proceed.');
  }

  const mongoUri = process.env.MONGODB_URI;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();

  if (!mongoUri || !email || !password) {
    throw new ResetError('MONGODB_URI, ADMIN_EMAIL, and ADMIN_PASSWORD must be configured.');
  }
  if (password.length < 8) {
    throw new ResetError('ADMIN_PASSWORD must be at least 8 characters after trimming.');
  }

  try {
    await mongoose.connect(mongoUri);
    const emailPattern = new RegExp(`^\\s*${escapeRegex(email)}\\s*$`, 'i');
    const matches = await User.find({ email: emailPattern }).select('+refreshToken');
    const users = matches.filter((user) => String(user.email).trim().toLowerCase() === email);

    if (users.length === 0) {
      throw new ResetError('No account matches ADMIN_EMAIL; no account was created or changed.');
    }
    if (users.length > 1) {
      throw new ResetError('Multiple accounts match ADMIN_EMAIL; no account was changed.');
    }

    const [user] = users;
    if (user.role !== 'admin') {
      throw new ResetError('The account matching ADMIN_EMAIL is not an admin; no account was changed.');
    }

    user.email = email;
    user.password = password;
    user.refreshToken = undefined;
    await user.save();
  } finally {
    await mongoose.disconnect();
  }
};

try {
  await resetAdminPassword();
  process.stdout.write('Admin password reset completed successfully.\n');
} catch (error) {
  const message = error instanceof ResetError
    ? error.message
    : `Operation failed (${error.name || 'Error'}). Check the server environment and MongoDB connectivity.`;
  process.stderr.write(`Admin password reset failed: ${message}\n`);
  process.exitCode = 1;
}