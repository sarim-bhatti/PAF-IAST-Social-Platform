import { useEffect, useState } from 'react'
import api from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
export default function Dashboard() {
      const { user } = useAuth()
  // 'checking' | 'connected' | 'offline'
  const [backend, setBackend] = useState('checking')

  useEffect(() => {
    api.get('/health')
      .then((res) => setBackend(res.data.database === 'connected' ? 'connected' : 'offline'))
      .catch(() => setBackend('offline'))
  }, [])

  const statusBadge = {
    checking: <span className="badge amber">Checking server...</span>,
    connected: <span className="badge green">Server and database connected</span>,
    offline: <span className="badge red">Server not reachable</span>,
  }[backend]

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
          <div className="stat-value" style={{ color: '#1D4F8C' }}>3</div>
          <div className="stat-note">this week (sample)</div>
        </div>
        <div className="card" style={{ background: '#E3F5EE', borderColor: '#CBEBDD' }}>
          <div className="stat-label">My active bookings</div>
          <div className="stat-value" style={{ color: '#1E6B52' }}>2</div>
          <div className="stat-note">sports and library (sample)</div>
        </div>
        <div className="card" style={{ background: '#FFF3DC', borderColor: '#F6E2B5' }}>
          <div className="stat-label">Today's menu</div>
          <div className="stat-value" style={{ color: '#7A4A00', fontSize: 18, marginTop: 10 }}>Cafeteria &amp; Mess</div>
          <div className="stat-note">updated by staff</div>
        </div>
      </section>

      <section className="grid2">
        <div className="card">
          <div className="card-head">
            <h2 className="card-title">Upcoming events</h2>
            <a className="link-btn" href="/societies">View all</a>
          </div>
          {[1, 2, 3].map((n) => (
            <div className="row" key={n}>
              <div>
                <div className="row-title">[Event title]</div>
                <div className="row-sub">[Society name] · [Date, time] · [Venue]</div>
              </div>
              <span className="badge blue">Open</span>
            </div>
          ))}
        </div>

        <div className="card">
          <h2 className="card-title">My bookings</h2>
          <div className="row">
            <div>
              <div className="row-title">[Sports facility]</div>
              <div className="row-sub">[Date] · [Time slot]</div>
            </div>
            <span className="badge green">Booked</span>
          </div>
          <div className="row">
            <div>
              <div className="row-title">[Discussion room]</div>
              <div className="row-sub">[Date] · [Time slot]</div>
            </div>
            <span className="badge green">Booked</span>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
            <a className="btn" href="/sports">Book a facility</a>
            <a className="link-btn" href="/sports">Booking history</a>
          </div>
        </div>
      </section>
    </>
  )
}