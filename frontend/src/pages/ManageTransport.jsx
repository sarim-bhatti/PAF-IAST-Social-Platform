import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const STATUS_BADGE = { open: 'green', closed: 'amber', completed: 'blue', cancelled: 'red' }
const REQUEST_BADGE = { requested: 'amber', accepted: 'green', declined: 'red', cancelled: 'red' }

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function ManageTransport() {
  const { user } = useAuth()
  const allowed = user.role === 'admin'

  const [tab, setTab] = useState('reports') // 'reports' | 'rides'
  const [reportFilter, setReportFilter] = useState('open')
  const [rideFilter, setRideFilter] = useState('')
  const [reports, setReports] = useState([])
  const [rides, setRides] = useState([])
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState([])
  const [openRideId, setOpenRideId] = useState(null)
  const [detail, setDetail] = useState(null)

  const loadReports = useCallback(async () => {
    try {
      const res = await api.get('/carpool/reports', { params: reportFilter ? { status: reportFilter } : {} })
      setReports(res.data.reports)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }, [reportFilter])

  const loadRides = useCallback(async () => {
    try {
      const res = await api.get('/carpool/rides/manage', { params: rideFilter ? { status: rideFilter } : {} })
      setRides(res.data.rides)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }, [rideFilter])

  useEffect(() => {
    if (!allowed) return
    setLoading(true)
    const job = tab === 'reports' ? loadReports() : loadRides()
    job.finally(() => setLoading(false))
  }, [allowed, tab, loadReports, loadRides])

  if (!allowed) return <Navigate to="/" replace />

  async function resolve(report) {
    setErrors([])
    try {
      await api.patch(`/carpool/reports/${report.id}/resolve`)
      await loadReports()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function cancelRide(rideId) {
    if (!window.confirm('Cancel this ride? Everyone in it will be told.')) return
    setErrors([])
    try {
      await api.patch(`/carpool/rides/${rideId}/status`, { action: 'cancel' })
      setOpenRideId(null)
      setDetail(null)
      await (tab === 'reports' ? loadReports() : loadRides())
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function showRide(rideId) {
    if (openRideId === rideId) {
      setOpenRideId(null)
      setDetail(null)
      return
    }
    try {
      const res = await api.get(`/carpool/rides/${rideId}`)
      setOpenRideId(rideId)
      setDetail(res.data.ride)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  function RideDetails() {
    if (!detail) return null
    return (
      <div style={{ background: '#F4F7FB', borderRadius: 10, padding: 12, marginTop: 8 }}>
        <div className="row-sub">Driver: {detail.driverName} · {prettyTime(detail.departAt)} · Meeting point: {detail.meetingPoint}</div>
        <div className="stat-label" style={{ marginTop: 8 }}>People who asked for a seat</div>
        {(detail.requests || []).length === 0 ? (
          <div className="row-sub">Nobody.</div>
        ) : (
          detail.requests.map((r) => (
            <div className="row-sub" key={r.id}>
              {r.fullName} <span className={`badge ${REQUEST_BADGE[r.status]}`}>{r.status}</span>
            </div>
          ))
        )}
      </div>
    )
  }

  return (
    <>
      <div>
        <h1 className="page-title">Manage transport</h1>
        <p className="page-sub">Read the reports students send about rides, and cancel a ride if it is not safe. To stop someone completely, suspend them in Manage users.</p>
      </div>

      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className={`btn ${tab === 'reports' ? '' : 'btn-light'}`} type="button" onClick={() => setTab('reports')}>Reports</button>
        <button className={`btn ${tab === 'rides' ? '' : 'btn-light'}`} type="button" onClick={() => setTab('rides')}>All rides</button>
        {tab === 'reports' ? (
          <label className="field" style={{ minWidth: 200, marginLeft: 'auto' }}>
            <span>Show</span>
            <select value={reportFilter} onChange={(e) => setReportFilter(e.target.value)}>
              <option value="">All</option>
              <option value="open">Open</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>
        ) : (
          <label className="field" style={{ minWidth: 200, marginLeft: 'auto' }}>
            <span>Show</span>
            <select value={rideFilter} onChange={(e) => setRideFilter(e.target.value)}>
              <option value="">All</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
        )}
      </div>

      <section className="card">
        {loading ? (
          <p>Loading...</p>
        ) : tab === 'reports' ? (
          reports.length === 0 ? (
            <p className="page-sub">No reports here.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} style={{ borderTop: '1px solid #E3E8EF', paddingTop: 12, marginTop: 12 }}>
                <div className="row" style={{ borderTop: 'none' }}>
                  <div>
                    <div className="row-title">{r.route} <span className={`badge ${r.status === 'open' ? 'amber' : 'green'}`}>{r.status}</span></div>
                    <div className="row-sub">Driver: {r.driverName} · Reported by: {r.reporterName}</div>
                    <div className="row-sub">{r.reason}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-small btn-light" type="button" onClick={() => showRide(r.rideId)}>
                      {openRideId === r.rideId ? 'Hide ride' : 'See ride'}
                    </button>
                    <button className="btn btn-small btn-danger" type="button" onClick={() => cancelRide(r.rideId)}>Cancel ride</button>
                    {r.status === 'open' && <button className="btn btn-small" type="button" onClick={() => resolve(r)}>Mark resolved</button>}
                  </div>
                </div>
                {openRideId === r.rideId && <RideDetails />}
              </div>
            ))
          )
        ) : rides.length === 0 ? (
          <p className="page-sub">No rides here.</p>
        ) : (
          rides.map((r) => (
            <div key={r.id} style={{ borderTop: '1px solid #E3E8EF', paddingTop: 12, marginTop: 12 }}>
              <div className="row" style={{ borderTop: 'none' }}>
                <div>
                  <div className="row-title">{r.origin} to {r.destination} <span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status}</span></div>
                  <div className="row-sub">Driver: {r.driverName} · {prettyTime(r.departAt)} · {r.acceptedCount} of {r.seats} seats taken</div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-small btn-light" type="button" onClick={() => showRide(r.id)}>
                    {openRideId === r.id ? 'Hide' : 'Details'}
                  </button>
                  {(r.status === 'open' || r.status === 'closed') && (
                    <button className="btn btn-small btn-danger" type="button" onClick={() => cancelRide(r.id)}>Cancel ride</button>
                  )}
                </div>
              </div>
              {openRideId === r.id && <RideDetails />}
            </div>
          ))
        )}
      </section>
    </>
  )
}