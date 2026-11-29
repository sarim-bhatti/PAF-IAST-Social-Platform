// Date helpers. The platform works in Pakistan time (Asia/Karachi).
const TIMEZONE = 'Asia/Karachi';

// Returns { date: 'YYYY-MM-DD', hour: 0-23 } for "now" in Pakistan time.
function nowInPakistan() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

// Adds days to a 'YYYY-MM-DD' string and returns a new 'YYYY-MM-DD' string.
function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

module.exports = { TIMEZONE, nowInPakistan, addDays };