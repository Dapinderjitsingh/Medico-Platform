import User from '../modules/user/user.model.js';
import { env } from '../config/env.js';
import { escapeRegex } from './escapeRegex.js';

export const seedAdmin = async () => {
  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  const emailPattern = new RegExp(`^\\s*${escapeRegex(email)}\\s*$`, 'i');
  const matchingUsers = await User.find({ email: emailPattern }).select('email').lean();
  const existingUsers = matchingUsers.filter(
    (user) => String(user.email).trim().toLowerCase() === email
  );
  if (existingUsers.length > 1) {
    throw new Error('Multiple accounts match the configured admin email; refusing to seed another account.');
  }
  if (existingUsers.length === 1) return;

  await User.create({
    name: env.ADMIN_NAME,
    email,
    password: env.ADMIN_PASSWORD.trim(),
    role: 'admin',
    isEmailVerified: true,
  });

  // eslint-disable-next-line no-console
  console.log(`Admin seeded: ${env.ADMIN_EMAIL}`);
};
