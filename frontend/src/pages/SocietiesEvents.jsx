import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import EventCard from '../components/EventCard.jsx'

const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }

export default function SocietiesEvents() {
  const { user } = useAuth()
  const canRegister = user.isVerified && user.status === 'active'

  const [tab, setTab] = useState('upcoming')
  const [societies, setSocieties] = useState([])
  const [societyId, setSocietyId] = useState('')
  const [events, setEvents] = useState([])
  const [mine, setMine] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [errors, setErrors] = useState([])

  const loadUpcoming = useCallback(async () => {
    try {
      const res = await api.get('/events', { params: societyId ? { societyId } : {} })
      setEvents(res.data.events)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }, [societyId])

  const loadMine = useCallback(async () => {
    try {
      const res = await api.get('/events/mine')
      setMine(res.data.events)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }, [])

  // Societies for the filter dropdown (loaded once)
  useEffect(() => {
    api.get('/societies')
      .then((res) => setSocieties(res.data.societies))
      .catch((err) => setErrors(getErrorMessages(err)))
  }, [])

  // Reload the lists when the tab or the society filter changes
  useEffect(() => {
    setLoading(true)
    const job = tab === 'upcoming' ? loadUpcoming() : loadMine()
    job.finally(() => setLoading(false))
  }, [tab, loadUpcoming, loadMine])

  async function handleRegister(event) {
    setErrors([])
    setBusyId(event.id)
    try {
      await api.post(`/events/${event.id}/register`)
      await Promise.all([loadUpcoming(), loadMine()])
    } catch (err) {
      setErrors(getErrorMessages(err))
      await loadUpcoming() // seats may have changed
    } finally {
      setBusyId(null)
    }
  }

  async function handleCancel(event) {
    if (!window.confirm(`Cancel your registration for "${event.title}"?`)) return
    setErrors([])
    setBusyId(event.id)
    try {
      await api.delete(`/events/${event.id}/register`)
      await Promise.all([loadUpcoming(), loadMine()])
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setBusyId(null)
    }
  }

  const list = tab === 'upcoming' ? events : mine

  return (
    <>
      <div>
        <h1 className="page-title">Societies &amp; Events</h1>
        <p className="page-sub">Find events, register, and keep track of your registrations.</p>
      </div>

      {!canRegister && (
        <div className="alert warn" role="status">
          Your account is waiting for verification by an administrator. You can browse events now and register once you are verified.
        </div>
      )}

      {errors.length > 0 && (
        <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className={`btn ${tab === 'upcoming' ? '' : 'btn-light'}`} type="button" onClick={() => setTab('upcoming')}>
          Upcoming events
        </button>
        <button className={`btn ${tab === 'mine' ? '' : 'btn-light'}`} type="button" onClick={() => setTab('mine')}>
          My registrations
        </button>

        {tab === 'upcoming' && (
          <label className="field" style={{ minWidth: 220, marginLeft: 'auto' }}>
            <span>Society</span>
            <select value={societyId} onChange={(e) => setSocietyId(e.target.value)}>
              <option value="">All societies</option>
              {societies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : list.length === 0 ? (
        <section className="card">
          <p className="page-sub">
            {tab === 'upcoming'
              ? 'No upcoming events right now. Check back soon.'
              : 'You have not registered for any event yet.'}
          </p>
        </section>
      ) : (
        <div style={gridStyle}>
          {list.map((ev) => (
            <EventCard
              key={ev.id}
              event={ev}
              canRegister={canRegister}
              busy={busyId === ev.id}
              onRegister={handleRegister}
              onCancel={handleCancel}
            />
          ))}
        </div>
      )}
    </>
  )
}