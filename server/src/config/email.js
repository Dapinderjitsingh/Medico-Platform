import nodemailer from 'nodemailer';
import { env } from './env.js';

const transporter = nodemailer.createTransport({
  host: env.EMAIL_HOST,
  port: Number(env.EMAIL_PORT),
  secure: Number(env.EMAIL_PORT) === 465,
  connectionTimeout: 10000,
  greetingTimeout: 5000,
  socketTimeout: 15000,
  auth: {
    user: env.EMAIL_USER,
    pass: env.EMAIL_PASS,
  },
});

// Skip the SMTP handshake entirely when BREVO_API_KEY is set — sendEmail.js
// routes through Brevo's HTTP API in that case and never touches this transporter.
if (!env.BREVO_API_KEY) {
  transporter.verify().catch((error) => {
    const code = /^[A-Z0-9_]+$/.test(error?.code || '') ? error.code : 'UNKNOWN';
    // eslint-disable-next-line no-console
    console.warn(
      `[Email] SMTP verification failed (${code}). Emails may not be sent.\n` +
      '  → For Gmail: use an App Password (Google Account → Security → App Passwords)\n' +
      '  → Set EMAIL_USER and EMAIL_PASS in your .env file'
    );
  });
}

export default transporter;
