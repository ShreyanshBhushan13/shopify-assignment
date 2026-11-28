const IST_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const IST_ISO_OFFSET_MINUTES = 330; // +05:30

/**
 * Normalizes any date input to a canonical UTC ISO-8601 string.
 */
export function toUtcIso(input) {
  const date = input ? new Date(input) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString();
  }
  return date.toISOString();
}

/**
 * Formats a UTC timestamp into human-readable Indian Standard Time (IST).
 */
export function formatIstDisplay(utcIso) {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return `${IST_FORMATTER.format(date)} IST`;
}

/**
 * Formats a UTC timestamp as an explicit +05:30 ISO string for exports/APIs.
 */
export function toIstIso(utcIso) {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return null;
  const shifted = new Date(date.getTime() + IST_ISO_OFFSET_MINUTES * 60 * 1000);
  return shifted.toISOString().replace('Z', '+05:30');
}

/**
 * Returns true if the event occurred outside the approved IST deployment window
 * (default 09:00 - 21:00 IST).
 */
export function isOutsideDeploymentWindow(utcIso, startHourIst = 9, endHourIst = 21) {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return false;
  const shifted = new Date(date.getTime() + IST_ISO_OFFSET_MINUTES * 60 * 1000);
  const hour = shifted.getUTCHours();
  return hour < startHourIst || hour >= endHourIst;
}
