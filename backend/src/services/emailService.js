const nodemailer = require('nodemailer');
const EmailConfig = require('../models/EmailConfig');

async function getActiveMailSettings() {
  const dbCfg = await EmailConfig.findOne({ key: 'main' }).lean().catch(() => null);
  const user = (dbCfg?.smtpUser || process.env.GMAIL_USER || process.env.SMTP_USER || '').trim();
  const rawPass = dbCfg?.smtpPass || process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '';
  const pass = String(rawPass).replace(/\s+/g, '');
  const host = (dbCfg?.smtpHost || process.env.SMTP_HOST || (user.endsWith('@gmail.com') ? 'smtp.gmail.com' : '')).trim();
  const port = Number(dbCfg?.smtpPort || process.env.SMTP_PORT || 465);
  const fromName = dbCfg?.fromName || 'HZTMS Bus Terminal';
  return { user, pass, host, port, fromName };
}

async function createTransporter() {
  const cfg = await getActiveMailSettings();
  if (!cfg.user || !cfg.pass) return { transporter: null, cfg };

  const isGmail = cfg.host.includes('gmail.com') || cfg.user.endsWith('@gmail.com');
  const transporter = isGmail
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: { user: cfg.user, pass: cfg.pass },
      })
    : nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.port === 465,
        auth: { user: cfg.user, pass: cfg.pass },
      });

  return { transporter, cfg };
}

function getClientBaseUrl(req) {
  const origin = req?.headers?.origin;
  if (origin) return origin.replace(/\/$/, '');
  const configured = (process.env.CLIENT_URL || '').split(',')[0]?.trim();
  return (configured || 'http://localhost:5173').replace(/\/$/, '');
}

async function sendEmail({ to, subject, html, text }) {
  const { transporter, cfg } = await createTransporter();
  if (!transporter) {
    console.log(`\n📧 [EMAIL PREVIEW - Gmail/SMTP not configured]\nTo: ${to}\nSubject: ${subject}\n${text || html}\n`);
    return {
      sent: false,
      simulated: true,
      error: 'Gmail / SMTP credentials are not configured yet. Configure them in Admin -> Email Settings.',
    };
  }

  try {
    const from = process.env.SMTP_FROM || `"${cfg.fromName}" <${cfg.user}>`;
    const info = await transporter.sendMail({ from, to, subject, html, text });
    return { sent: true, simulated: false, messageId: info.messageId, to };
  } catch (err) {
    console.error('Email send error:', err.message);
    return { sent: false, simulated: false, error: err.message };
  }
}

module.exports = { sendEmail, getClientBaseUrl, getActiveMailSettings, createTransporter };
