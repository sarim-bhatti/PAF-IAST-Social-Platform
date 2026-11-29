import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

export function prettyStart(startsAt) {
  const d = new Date(startsAt)
  return d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function Events() {
  const { user } = useAuth()
  const canRegister = user.isVerified && user.status === 'active'

  const [events, setEvents] = useState([])
  const [mine, setMine] = useState([])
  const [societies, setSocieties] = useState([])
  const [societyId, setSocietyId] = useState('')
  const [message, setMessage] = useState(null) // { type: 'ok' | 'error', text }
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    try {
      const [evRes, mineRes] = await Promise.all([
        api.get('/events', { params: societyId ? { societyId } : {} }),
        api.get('/events/mine'),
      ])
      setEvents(evRes.data.events)
      setMine(mineRes.data.events.filter((e) => e.myStatus === 'registered'))
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    } finally {
      setLoading(false)
    }
  }, [societyId])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    api.get('/societies')
      .then((res) => setSocieties(res.data.societies))
      .catch(() => {})
  }, [])

  async function register(ev) {
    setMessage(null)
    setBusyId(ev.id)
    try {
      await api.post(`/events/${ev.id}/register`)
      setMessage({ type: 'ok', text: `You are registered for "${ev.title}".` })
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    }
    setBusyId(null)
    await load()
  }

  async function unregister(ev) {
    setMessage(null)
    setBusyId(ev.id)
    try {
      await api.delete(`/events/${ev.id}/register`)
      setMessage({ type: 'ok', text: `Your registration for "${ev.title}" was cancelled.` })
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    }
    setBusyId(null)
    await load()
  }

  function actionFor(ev) {
    if (ev.status === 'cancelled') return <span className="badge red">Cancelled</span>
    if (ev.myStatus === 'registered') {
      return (
        <button className="btn btn-small btn-danger" type="button" disabled={busyId === ev.id} onClick={() => unregister(ev)}>
          Cancel registration
        </button>
      )
    }
    if (ev.seatsLeft === 0) return <span className="badge amber">Full</span>
    return (
      <button className="btn btn-small" type="button" disabled={!canRegister || busyId === ev.id} onClick={() => register(ev)}>
        Register
      </button>
    )
  }

  return (
    <>
      <div>
        <h1 className="page-title">Societies and events</h1>
        <p className="page-sub">Find upcoming events and register with one tap.</p>
      </div>

      {!canRegister && (
        <div className="alert warn" role="status">
          Your account is waiting for verification. You can browse events, but registering opens after an administrator verifies you.
        </div>
      )}
      {message && (
        <div className={`alert ${message.type === 'ok' ? 'ok' : 'error'}`} role="alert">{message.text}</div>
      )}

      <section className="card">
        <h2 className="card-title">My registered events</h2>
        {mine.length === 0 ? (
          <p className="page-sub">You have not registered for any event yet.</p>
        ) : (
          mine.map((ev) => (
            <div className="row" key={ev.id}>
              <div>
                <div className="row-title">{ev.title}</div>
                <div className="row-sub">{ev.societyName} · {prettyStart(ev.startsAt)} · {ev.venue}</div>
              </div>
              <span className={`badge ${ev.status === 'cancelled' ? 'red' : 'green'}`}>
                {ev.status === 'cancelled' ? 'Event cancelled' : 'Registered'}
              </span>
            </div>
          ))
        )}
      </section>

      <label className="field" style={{ maxWidth: 320 }}>
        <span>Society</span>
        <select value={societyId} onChange={(e) => setSocietyId(e.target.value)}>
          <option value="">All societies</option>
          {societies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>

      {loading ? (
        <p>Loading...</p>
      ) : events.length === 0 ? (
        <section className="card"><p className="page-sub">No upcoming events right now.</p></section>
      ) : (
        <div className="event-grid">
          {events.map((ev) => (
            <article className="card event-card" key={ev.id}>
              <div className="badge blue" style={{ alignSelf: 'flex-start' }}>{ev.societyName}</div>
              <h3 className="event-title">{ev.title}</h3>
              <div className="row-sub">{prettyStart(ev.startsAt)}</div>
              <div className="row-sub">{ev.venue}</div>
              {ev.description && <p className="event-desc">{ev.description}</p>}
              <div className="row-sub">
                {ev.seatsLeft === null
                  ? `${ev.registeredCount} registered · open seats`
                  : `${ev.registeredCount} registered · ${ev.seatsLeft} seat${ev.seatsLeft === 1 ? '' : 's'} left`}
              </div>
              <div style={{ marginTop: 'auto' }}>{actionFor(ev)}</div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}