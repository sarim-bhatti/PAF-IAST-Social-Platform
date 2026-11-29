// Date helpers. The platform works in Pakistan time (Asia/Karachi).
const TZ = 'Asia/Karachi'

// Today's date in Pakistan as 'YYYY-MM-DD'.
export function todayInPakistan() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}

// Adds days to a 'YYYY-MM-DD' string.
export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// 'Mon, 30 Nov' from 'YYYY-MM-DD'.
export function prettyDate(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// 16 -> '16:00 - 17:00'
export function hourRange(hour) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(hour)}:00 - ${pad(hour + 1)}:00`
}