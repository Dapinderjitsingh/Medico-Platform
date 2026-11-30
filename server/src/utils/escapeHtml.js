const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

// Escapes HTML-significant characters in user-controlled strings before they're
// interpolated into email template literals — without this, a crafted name,
// cancellation reason, etc. renders as live HTML in transactional emails sent
// to other users (the doctor, the patient, admins).
export const escapeHtml = (value) => {
  if (value === undefined || value === null) return '';
  return String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
};
