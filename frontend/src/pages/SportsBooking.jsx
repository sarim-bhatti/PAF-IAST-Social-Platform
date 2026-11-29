import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { todayInPakistan, addDays, prettyDate, hourRange } from '../utils/dates.js'

const MAX_DAYS_AHEAD = 7 // same rule as the backend

export default function SportsBooking() {
  const { user } = useAuth()
  const today = todayInPakistan()
  const dates = Array.from({ length: MAX_DAYS_AHEAD + 1 }, (_, i) => addDays(today, i))

  const [facilities, setFacilities] = useState([])
  const [facilityId, setFacilityId] = useState(null)
  const [date, setDate] = useState(today)
  const [slots, setSlots] = useState([])
  const [mine, setMine] = useState([])
  const [message, setMessage] = useState(null) // { type: 'ok' | 'error', text }
  const [loadingSlots, setLoadingSlots] = useState(false)

  const canBook = user.isVerified && user.status === 'active'

  const loadMine = useCallback(async () => {
    try {
      const res = await api.get('/reservations/mine')
      setMine(res.data.reservations.filter((r) => r.facilityType === 'sports'))
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    }
  }, [])

  const loadSlots = useCallback(async () => {
    if (!facilityId) return
    setLoadingSlots(true)
    try {
      const res = await api.get('/reservations/availability', { params: { facilityId, date } })
      setSlots(res.data.slots)
    } catch (err) {
      setSlots([])
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    } finally {
      setLoadingSlots(false)
    }
  }, [facilityId, date])

  // Load facilities once.
  useEffect(() => {
    api.get('/facilities', { params: { type: 'sports' } })
      .then((res) => {
        setFacilities(res.data.facilities)
        if (res.data.facilities.length > 0) setFacilityId(res.data.facilities[0].id)
      })
      .catch((err) => setMessage({ type: 'error', text: getErrorMessages(err)[0] }))
    loadMine()
  }, [loadMine])

  useEffect(() => { loadSlots() }, [loadSlots])

  async function book(hour) {
    setMessage(null)
    try {
      await api.post('/reservations', { facilityId, date, hour })
      setMessage({ type: 'ok', text: `Booked ${hourRange(hour)} on ${prettyDate(date)}.` })
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    }
    await Promise.all([loadSlots(), loadMine()])
  }

  async function cancel(id) {
    setMessage(null)
    try {
      await api.patch(`/reservations/${id}/cancel`)
      setMessage({ type: 'ok', text: 'Booking cancelled.' })
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    }
    await Promise.all([loadSlots(), loadMine()])
  }

  const upcoming = mine.filter((r) => r.status === 'confirmed' && r.date >= today)

  return (
    <>
      <div>
        <h1 className="page-title">Sports booking</h1>
        <p className="page-sub">Pick a facility and a date, then tap a free slot. Each slot is one hour.</p>
      </div>

      {!canBook && (
        <div className="alert warn" role="status">
          Your account is waiting for verification. You can look at slots, but booking opens after an administrator verifies you.
        </div>
      )}
      {message && (
        <div className={`alert ${message.type === 'ok' ? 'ok' : 'error'}`} role="alert">{message.text}</div>
      )}

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <label className="field" style={{ maxWidth: 320 }}>
          <span>Facility</span>
          <select value={facilityId || ''} onChange={(e) => setFacilityId(Number(e.target.value))}>
            {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>

        <div>
          <div className="stat-label" style={{ marginBottom: 8 }}>Date</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {dates.map((d) => (
              <button key={d} type="button" className={d === date ? 'btn btn-small' : 'btn btn-small btn-light'}
                      onClick={() => setDate(d)}>
                {prettyDate(d)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="stat-label" style={{ marginBottom: 8 }}>Time slots</div>
          {loadingSlots ? (
            <p className="page-sub">Loading slots...</p>
          ) : slots.length === 0 ? (
            <p className="page-sub">No slots to show.</p>
          ) : (
            <div className="slot-grid">
              {slots.map((s) => (
                <button key={s.hour} type="button"
                        className={`slot ${s.status}`}
                        disabled={s.status !== 'free' || !canBook}
                        onClick={() => book(s.hour)}>
                  <span>{hourRange(s.hour)}</span>
                  <small>{s.status === 'free' ? 'Free' : s.status === 'booked' ? 'Booked' : 'Passed'}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">My upcoming bookings</h2>
        {upcoming.length === 0 ? (
          <p className="page-sub">No upcoming sports bookings.</p>
        ) : (
          upcoming.map((r) => (
            <div className="row" key={r.id}>
              <div>
                <div className="row-title">{r.facilityName}</div>
                <div className="row-sub">{prettyDate(r.date)} · {hourRange(r.hour)}</div>
              </div>
              <button className="btn btn-small btn-danger" type="button" onClick={() => cancel(r.id)}>Cancel</button>
            </div>
          ))
        )}
      </section>

      <section className="card" style={{ overflowX: 'auto' }}>
        <h2 className="card-title">Booking history</h2>
        {mine.length === 0 ? (
          <p className="page-sub">No bookings yet.</p>
        ) : (
          <table className="table">
            <thead><tr><th>Facility</th><th>Date</th><th>Time</th><th>Status</th></tr></thead>
            <tbody>
              {mine.map((r) => (
                <tr key={r.id}>
                  <td>{r.facilityName}</td>
                  <td>{prettyDate(r.date)}</td>
                  <td>{hourRange(r.hour)}</td>
                  <td>
                    <span className={`badge ${r.status === 'confirmed' ? 'green' : r.status === 'cancelled' ? 'red' : 'blue'}`}>
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}