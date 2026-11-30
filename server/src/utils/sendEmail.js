import transporter from '../config/email.js';
import { env } from '../config/env.js';

const parseFromHeader = (raw) => {
  const match = /^(.*)<(.+)>$/.exec(raw?.trim() || '');
  if (match) return { name: match[1].trim().replace(/^"|"$/g, '') || 'MediBook', email: match[2].trim() };
  return { name: 'MediBook', email: raw };
};

// Render (and most PaaS free tiers) block outbound SMTP ports, so SMTP can work
// perfectly on localhost and still silently fail/time out once deployed. Brevo's
// transactional email API rides over plain HTTPS and sidesteps that entirely,
// so it's preferred whenever a key is configured — SMTP remains as the fallback
// for local dev or providers other than Brevo.
const sendViaBrevoApi = async ({ to, subject, html }) => {
  const { name, email } = parseFromHeader(env.EMAIL_FROM || `MediBook <${env.EMAIL_USER}>`);

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: { name, email },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Brevo API error ${res.status}: ${body}`);
  }
};

const sendViaSmtp = async ({ to, subject, html }) => {
  const send = transporter.sendMail({
    from: env.EMAIL_FROM || `MediBook <${env.EMAIL_USER}>`,
    to,
    subject,
    html,
  });

  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('SMTP timeout after 12 s')), 12000)
  );

  await Promise.race([send, timeout]);
};

export const sendEmail = async ({ to, subject, html }) => {
  if (env.BREVO_API_KEY) {
    await sendViaBrevoApi({ to, subject, html });
  } else {
    await sendViaSmtp({ to, subject, html });
  }
};
