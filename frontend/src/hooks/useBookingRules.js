import { useEffect, useState } from 'react'
import api from '../api/client.js'

// Reads the booking rules set by the admin (days ahead, slots per day).
export default function useBookingRules() {
  const [rules, setRules] = useState({ maxDaysAhead: 7, maxPerDay: 2 })

  useEffect(() => {
    api.get('/settings/booking-rules')
      .then((res) => setRules(res.data.rules))
      .catch(() => {}) // keep the defaults if the request fails
  }, [])

  return rules
}