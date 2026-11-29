import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { prettyDate, hourRange } from '../utils/dates.js'

const STATUS_BADGE = { confirmed: 'green', cancelled: 'red', completed: 'blue' }

export default function AdminBookings() {
  const [facilities, setFacilities] = useState([])
  const [filters, setFilters] = useState({ date: '', facilityId: '', status: '' })
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState(null) // { type: 'ok' | 'error', text }

  useEffect(() => {
    api.get('/facilities', { params: { all: 1 } })
      .then((res) => setFacilities(res.data.facilities))
      .catch((err) => setMessage({ type: 'error', text: getErrorMessages(err)[0] }))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    const params = {}
    if (filters.date) params.date = filters.date
    if (filters.facilityId) params.facilityId = filters.facilityId
    if (filters.status) params.status = filters.status
    try {
      const res = await api.get('/reservations', { params })
      setRows(res.data.reservations)
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => { load() }, [load])

  function setFilter(field) {
    return (e) => setFilters({ ...filters, [field]: e.target.value })
  }

  async function cancel(row) {
    if (!window.confirm(`Cancel ${row.facilityName} on ${prettyDate(row.date)}, ${hourRange(row.hour)}?`)) return
    setMessage(null)
    try {
      await api.patch(`/reservations/${row.id}/cancel`)
      setMessage({ type: 'ok', text: 'Booking cancelled. The slot is free again.' })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessages(err)[0] })
    }
  }

  return (
    <>
      <div>
        <h1 className="page-title">Bookings overview</h1>
        <p className="page-sub">Every sports and library booking. Names are visible to administrators only.</p>
      </div>

      {message && (
        <div className={`alert ${message.type === 'ok' ? 'ok' : 'error'}`} role="alert">{message.text}</div>
      )}

      <section className="card">
        <div className="form-grid">
          <label className="field"><span>Date</span>
            <input type="date" value={filters.date} onChange={setFilter('date')} />
          </label>
          <label className="field"><span>Facility</span>
            <select value={filters.facilityId} onChange={setFilter('facilityId')}>
              <option value="">All facilities</option>
              {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Status</span>
            <select value={filters.status} onChange={setFilter('status')}>
              <option value="">All</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
              <option value="completed">Completed</option>
            </select>
          </label>
        </div>
        {(filters.date || filters.facilityId || filters.status) && (
          <div style={{ marginTop: 12 }}>
            <button className="btn btn-small btn-light" type="button"
                    onClick={() => setFilters({ date: '', facilityId: '', status: '' })}>
              Clear filters
            </button>
          </div>
        )}
      </section>

      <section className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <p>Loading...</p>
        ) : rows.length === 0 ? (
          <p className="page-sub">No bookings match these filters.</p>
        ) : (
          <>
            <p className="row-sub" style={{ marginTop: 0 }}>Showing {rows.length} booking{rows.length === 1 ? '' : 's'} (latest 300 at most).</p>
            <table className="table">
              <thead>
                <tr><th>Date</th><th>Time</th><th>Facility</th><th>Booked by</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{prettyDate(r.date)}</td>
                    <td>{hourRange(r.hour)}</td>
                    <td>{r.facilityName}<div className="row-sub">{r.facilityType === 'sports' ? 'Sports' : 'Library room'}</div></td>
                    <td>{r.userName}<div className="row-sub">{r.userEmail}</div></td>
                    <td><span className={`badge ${STATUS_BADGE[r.status] || 'blue'}`}>{r.status}</span></td>
                    <td>
                      {r.status === 'confirmed' && (
                        <button className="btn btn-small btn-danger" type="button" onClick={() => cancel(r)}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </>
  )
}