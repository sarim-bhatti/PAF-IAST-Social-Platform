import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { todayInPakistan, prettyDate, hourRange } from '../utils/dates.js'
import { todayDayNumber, itemIsOnDay } from '../utils/menuDay.js'
import { QUICK_LINKS } from '../utils/links.js'

function prettyStart(startsAt) {
  const d = new Date(startsAt)
  return d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function Dashboard() {
  const { user } = useAuth()
  const [backend, setBackend] = useState('checking') // 'checking' | 'connected' | 'offline'
  const [events, setEvents] = useState([])
  const [bookings, setBookings] = useState([])
  const [menuToday, setMenuToday] = useState(null) // { cafeteria: n, mess: n } or null
  const [announcements, setAnnouncements] = useState([])

  useEffect(() => {
    api.get('/health')
      .then((res) => setBackend(res.data.database === 'connected' ? 'connected' : 'offline'))
      .catch(() => setBackend('offline'))

    api.get('/events').then((res) => setEvents(res.data.events)).catch(() => {})
    api.get('/announcements').then((res) => setAnnouncements(res.data.announcements)).catch(() => {})

    const today = todayInPakistan()
    api.get('/reservations/mine')
      .then((res) => setBookings(res.data.reservations.filter((r) => r.status === 'confirmed' && r.date >= today)))
      .catch(() => {})

    // Count today's available menu items for every visible outlet.
    const day = todayDayNumber()
    api.get('/menus/outlets')
      .then(async (res) => {
        const counts = { cafeteria: 0, mess: 0 }
        await Promise.all(res.data.outlets.map(async (o) => {
          const r = await api.get(`/menus/outlets/${o.id}/items`)
          counts[o.type] += r.data.items.filter((i) => i.isAvailable && itemIsOnDay(i, day)).length
        }))
        setMenuToday(counts)
      })
      .catch(() => setMenuToday(null))
  }, [])

  const statusBadge = {
    checking: <span className="badge amber">Checking server...</span>,
    connected: <span className="badge green">Server and database connected</span>,
    offline: <span className="badge red">Server not reachable</span>,
  }[backend]

  const shownEvents = events.filter((e) => e.status === 'published').slice(0, 3)
  const registeredCount = events.filter((e) => e.myStatus === 'registered' && e.status === 'published').length
  const links = QUICK_LINKS.filter((l) => l.url)

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <h1 className="page-title">Welcome back, {user.fullName}</h1>
          <p className="page-sub">Everything for campus life, in one place.</p>
        </div>
        {statusBadge}
      </div>

      <section className="grid3" aria-label="Quick overview">
        <div className="card" style={{ background: '#E8F1FB', borderColor: '#D3E4F7' }}>
          <div className="stat-label">Upcoming events</div>
          <div className="stat-value" style={{ color: '#1D4F8C' }}>{events.filter((e) => e.status === 'published').length}</div>
          <div className="stat-note">{registeredCount} you registered for</div>
        </div>
        <div className="card" style={{ background: '#E3F5EE', borderColor: '#CBEBDD' }}>
          <div className="stat-label">My active bookings</div>
          <div className="stat-value" style={{ color: '#1E6B52' }}>{bookings.length}</div>
          <div className="stat-note">upcoming bookings</div>
        </div>
        <div className="card" style={{ background: '#FFF3DC', borderColor: '#F6E2B5' }}>
          <div className="stat-label">Today's menu</div>
          {menuToday === null ? (
            <div className="stat-note" style={{ marginTop: 10 }}>Menu is not available right now.</div>
          ) : (
            <>
              <div className="stat-value" style={{ color: '#7A4A00', fontSize: 18, marginTop: 10 }}>
                Cafeteria {menuToday.cafeteria} · Mess {menuToday.mess}
              </div>
              <div className="stat-note">items available today</div>
            </>
          )}
          <Link className="link-btn" to="/menus">See the menus</Link>
        </div>
      </section>

      <section className="grid2">
        <div className="card">
          <div className="card-head">
            <h2 className="card-title">Upcoming events</h2>
            <Link className="link-btn" to="/societies">View all</Link>
          </div>
          {shownEvents.length === 0 ? (
            <p className="page-sub">No upcoming events right now.</p>
          ) : (
            shownEvents.map((ev) => (
              <div className="row" key={ev.id}>
                <div>
                  <div className="row-title">{ev.title}</div>
                  <div className="row-sub">{ev.societyName} · {prettyStart(ev.startsAt)} · {ev.venue}</div>
                </div>
                {ev.myStatus === 'registered' ? (
                  <span className="badge green">Registered</span>
                ) : ev.seatsLeft === 0 ? (
                  <span className="badge amber">Full</span>
                ) : (
                  <span className="badge blue">Open</span>
                )}
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 className="card-title">My bookings</h2>
          {bookings.length === 0 ? (
            <p className="page-sub" style={{ marginTop: 12 }}>No upcoming bookings.</p>
          ) : (
            bookings.slice(0, 4).map((r) => (
              <div className="row" key={r.id}>
                <div>
                  <div className="row-title">{r.facilityName}</div>
                  <div className="row-sub">{prettyDate(r.date)} · {hourRange(r.hour)}</div>
                </div>
                <span className="badge green">Booked</span>
              </div>
            ))
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
            <Link className="btn" to="/sports">Book a facility</Link>
            <Link className="link-btn" to="/sports">Booking history</Link>
          </div>
        </div>
      </section>

      <section className="grid2">
        <div className="card">
          <div className="card-head">
            <h2 className="card-title">Latest announcements</h2>
            <Link className="link-btn" to="/societies">Societies</Link>
          </div>
          {announcements.length === 0 ? (
            <p className="page-sub">No announcements right now.</p>
          ) : (
            announcements.slice(0, 3).map((a) => (
              <div className="row" key={a.id}>
                <div>
                  <div className="row-title">{a.title}</div>
                  <div className="row-sub">{a.societyName} · {prettyStart(a.createdAt)}</div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 className="card-title">Campus services</h2>
          <div className="row">
            <div>
              <div className="row-title">Home food</div>
              <div className="row-sub">Order together from student kitchens</div>
            </div>
            <Link className="btn btn-small btn-light" to="/home-food">Open</Link>
          </div>
          <div className="row">
            <div>
              <div className="row-title">Blood donors</div>
              <div className="row-sub">Find or offer help in an emergency</div>
            </div>
            <Link className="btn btn-small btn-light" to="/blood">Open</Link>
          </div>
          <div className="row">
            <div>
              <div className="row-title">Transport</div>
              <div className="row-sub">Share a ride with other students</div>
            </div>
            <Link className="btn btn-small btn-light" to="/carpool">Open</Link>
          </div>
        </div>
      </section>

      {links.length > 0 && (
        <section className="card">
          <h2 className="card-title">Official links</h2>
          <p className="page-sub">These open the official services in a new tab. This platform is not an official university system.</p>
          {links.map((l) => (
            <div className="row" key={l.label}>
              <div>
                <div className="row-title">{l.label}</div>
                <div className="row-sub">{l.note}</div>
              </div>
              <a className="btn btn-small btn-light" href={l.url} target="_blank" rel="noopener noreferrer">Open</a>
            </div>
          ))}
        </section>
      )}
    </>
  )
}