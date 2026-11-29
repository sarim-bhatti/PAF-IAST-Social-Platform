import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const TIMETABLR_URL = 'https://www.timetablr.tech'

function prettyStart(startsAt) {
  const d = new Date(startsAt)
  return d.toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

// "Now" in Pakistan, the same clock the backend uses for bookings.
function nowInPakistan() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (type) => parts.find((p) => p.type === type).value
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) }
}

const pad = (n) => String(n).padStart(2, '0')

function describeBooking(b) {
  const day = new Date(`${b.date}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short',
  })
  return {
    facility: b.facilityName,
    when: `${day} · ${pad(b.hour)}:00 - ${pad(b.hour + 1)}:00`,
  }
}

// A confirmed booking that has not finished yet.
function isUpcoming(b, now) {
  if (b.status !== 'confirmed') return false
  return b.date > now.date || (b.date === now.date && b.hour >= now.hour)
}

export default function Dashboard() {
  const { user } = useAuth()

  // 'checking' | 'connected' | 'offline'
  const [backend, setBackend] = useState('checking')
  const [events, setEvents] = useState(null)      // null = still loading
  const [bookings, setBookings] = useState(null)  // null = still loading
  const [eventsFailed, setEventsFailed] = useState(false)
  const [bookingsFailed, setBookingsFailed] = useState(false)

  useEffect(() => {
    api.get('/health')
      .then((res) => setBackend(res.data.database === 'connected' ? 'connected' : 'offline'))
      .catch(() => setBackend('offline'))

    api.get('/events')
      .then((res) => setEvents(res.data.events.filter((e) => e.status === 'published')))
      .catch(() => { setEvents([]); setEventsFailed(true) })

    api.get('/reservations/mine')
      .then((res) => setBookings(res.data.reservations))
      .catch(() => { setBookings([]); setBookingsFailed(true) })
  }, [])

  const statusBadge = {
    checking: <span className="badge amber">Checking server...</span>,
    connected: <span className="badge green">Server and database connected</span>,
    offline: <span className="badge red">Server not reachable</span>,
  }[backend]

  const now = nowInPakistan()
  // Soonest first (the API sends newest first, so we sort here).
  const upcomingBookings = (bookings || [])
    .filter((b) => isUpcoming(b, now))
    .sort((a, b) => (a.date === b.date ? a.hour - b.hour : a.date < b.date ? -1 : 1))
  const nextEvents = (events || []).slice(0, 3)

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <h1 className="page-title">Welcome back, {user.fullName}</h1>
          <p className="page-sub">Everything for campus life, in one place.</p>
        </div>
        {statusBadge}
      </div>

      {!(user.isVerified && user.status === 'active') && (
        <div className="alert warn" role="status">
          Your account is waiting for verification by an administrator. You can browse now and book or register once you are verified.
        </div>
      )}

      <section className="grid3" aria-label="Quick overview">
        <div className="card" style={{ background: '#E8F1FB', borderColor: '#D3E4F7' }}>
          <div className="stat-label">Upcoming events</div>
          <div className="stat-value" style={{ color: '#1D4F8C' }}>{events === null ? '...' : events.length}</div>
          <div className="stat-note">published and coming up</div>
        </div>

        <div className="card" style={{ background: '#E3F5EE', borderColor: '#CBEBDD' }}>
          <div className="stat-label">My upcoming bookings</div>
          <div className="stat-value" style={{ color: '#1E6B52' }}>{bookings === null ? '...' : upcomingBookings.length}</div>
          <div className="stat-note">sports and library rooms</div>
        </div>

        <div className="card" style={{ background: '#FFF3DC', borderColor: '#F6E2B5' }}>
          <div className="stat-label">Timetable</div>
          <div className="stat-value" style={{ color: '#7A4A00', fontSize: 18, marginTop: 10 }}>PAF-IAST on Timetablr</div>
          <a className="link-btn" href={TIMETABLR_URL} target="_blank" rel="noopener noreferrer">
            Open Timetablr
          </a>
        </div>
      </section>

      <section className="grid2">
        <div className="card">
          <div className="card-head">
            <h2 className="card-title">Upcoming events</h2>
            <Link className="link-btn" to="/societies">View all</Link>
          </div>

          {events === null ? (
            <p className="page-sub">Loading...</p>
          ) : eventsFailed ? (
            <p className="page-sub">Could not load events right now.</p>
          ) : nextEvents.length === 0 ? (
            <p className="page-sub">No upcoming events yet.</p>
          ) : (
            nextEvents.map((ev) => (
              <div className="row" key={ev.id}>
                <div>
                  <div className="row-title">{ev.title}</div>
                  <div className="row-sub">{ev.societyName} · {prettyStart(ev.startsAt)} · {ev.venue}</div>
                </div>
                {ev.myStatus === 'registered' ? (
                  <span className="badge green">Registered</span>
                ) : ev.seatsLeft === 0 ? (
                  <span className="badge red">Full</span>
                ) : (
                  <span className="badge blue">Open</span>
                )}
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 className="card-title">My bookings</h2>

          {bookings === null ? (
            <p className="page-sub">Loading...</p>
          ) : bookingsFailed ? (
            <p className="page-sub">Could not load bookings right now.</p>
          ) : upcomingBookings.length === 0 ? (
            <p className="page-sub">You have no upcoming bookings.</p>
          ) : (
            upcomingBookings.slice(0, 3).map((b) => {
              const info = describeBooking(b)
              return (
                <div className="row" key={b.id}>
                  <div>
                    <div className="row-title">{info.facility}</div>
                    <div className="row-sub">{info.when}</div>
                  </div>
                  <span className="badge green">Booked</span>
                </div>
              )
            })
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
            <Link className="btn" to="/sports">Book a facility</Link>
            <Link className="link-btn" to="/sports">Booking history</Link>
          </div>
        </div>
      </section>
    </>
  )
}