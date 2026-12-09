// Shared input validation helpers

function isValidLettersName(value) {
  const trimmed = String(value || '').trim();
  if (trimmed.length < 2 || trimmed.length > 80) return false;
  // Allows English letters, Amharic/Ethiopic characters, spaces, apostrophes, and hyphens; forbids digits
  if (/\d/.test(trimmed)) return false;
  return /^[A-Za-z\u1200-\u137F\s'-]+$/.test(trimmed);
}

function isValidPhone(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed || /[a-zA-Z]/.test(trimmed)) return false;
  const normalized = trimmed.replace(/[\s()-]/g, '');
  return /^\+?\d{9,15}$/.test(normalized);
}

function isValidDateString(value) {
  const trimmed = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const d = new Date(`${trimmed}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === trimmed;
}

function normalizeText(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

module.exports = {
  isValidLettersName,
  isValidPhone,
  isValidDateString,
  normalizeText,
};
