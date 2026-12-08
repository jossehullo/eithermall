const BUSINESS_TIME_ZONE = 'Africa/Nairobi';

/**
 * Returns today's business date in Kenya.
 * Format: YYYY-MM-DD
 */
export function getKenyaBusinessDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = {};

  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  return `${values.year}-${values.month}-${values.day}`;
}

/**
 * Converts YYYY-MM-DD into a UTC Date representing
 * midnight at the start of that date in Kenya.
 */
export function getKenyaBusinessDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);

  // Kenya is UTC+3.
  return new Date(Date.UTC(year, month - 1, day) - 3 * 60 * 60 * 1000);
}
