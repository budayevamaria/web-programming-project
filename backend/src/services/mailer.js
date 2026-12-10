/**
 * Sends email. With SMTP_URL set (e.g. smtps://user:pass@smtp.example.com:465) mail goes
 * out for real; without it (local development) the message is written to the server log,
 * so a reset link can be copied from `docker compose logs server`.
 */
const nodemailer = require('nodemailer');

const smtpUrl = process.env.SMTP_URL || '';
const from = process.env.MAIL_FROM || 'HomeSync <no-reply@homesync.local>';
let transport = null;

function getTransport() {
  if (!smtpUrl) return null;
  if (!transport) transport = nodemailer.createTransport(smtpUrl);
  return transport;
}

async function sendMail({ to, subject, text }) {
  const t = getTransport();
  if (!t) {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`\n[mail] (no SMTP_URL set, not sent)\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    }
    return { delivered: false };
  }
  await t.sendMail({ from, to, subject, text });
  return { delivered: true };
}

module.exports = { sendMail, mailConfigured: () => Boolean(smtpUrl) };
