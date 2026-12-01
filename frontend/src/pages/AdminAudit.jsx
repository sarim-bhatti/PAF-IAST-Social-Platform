import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const AREAS = [
  { value: '', label: 'Everything' },
  { value: 'user', label: 'Users' },
  { value: 'society', label: 'Societies' },
  { value: 'event', label: 'Events' },
  { value: 'facility', label: 'Facilities' },
  { value: 'reservation', label: 'Bookings' },
  { value: 'settings', label: 'Settings' },
    { value: 'menu', label: 'Menus' },
]

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi',
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function AdminAudit() {
  const [area, setArea] = useState('')
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/audit', { params: area ? { area } : {} })
      setEntries(res.data.entries)
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setLoading(false)
    }
  }, [area])

  useEffect(() => { load() }, [load])

  return (
    <>
      <div>
        <h1 className="page-title">Audit log</h1>
        <p className="page-sub">A read-only record of important actions. Times are in Pakistan time.</p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}

      <section className="card" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="field" style={{ minWidth: 220 }}>
          <span>Show</span>
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            {AREAS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>
        <button className="btn btn-light" type="button" onClick={load}>Refresh</button>
      </section>

      <section className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <p>Loading...</p>
        ) : entries.length === 0 ? (
          <p className="page-sub">Nothing recorded here yet.</p>
        ) : (
          <>
            <p className="row-sub" style={{ marginTop: 0 }}>Latest {entries.length} entries.</p>
            <table className="table">
              <thead>
                <tr><th>When</th><th>Who</th><th>Action</th><th>About</th><th>Details</th></tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{prettyTime(e.createdAt)}</td>
                    <td>{e.userName || 'Unknown user'}<div className="row-sub">{e.userEmail || ''}</div></td>
                    <td><span className="badge blue">{e.action}</span></td>
                    <td>{e.targetType ? `${e.targetType} #${e.targetId ?? '-'}` : '-'}</td>
                    <td>{e.details || '-'}</td>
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