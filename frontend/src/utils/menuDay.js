// Menu helpers. Days are numbered 1 = Monday ... 7 = Sunday (same as the backend).
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export const MEALS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
]

// Today's day number in Pakistan time (1 = Monday ... 7 = Sunday).
export function todayDayNumber() {
  const short = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'Asia/Karachi' }).format(new Date())
  const order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return order.indexOf(short) + 1
}

// An item shows on a day if it is "every day" (null) or set for that exact day.
export function itemIsOnDay(item, day) {
  return item.dayOfWeek === null || item.dayOfWeek === day
}