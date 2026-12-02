import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const STATUS_BADGE = { pending: 'amber', accepted: 'green', declined: 'red', cancelled: 'blue' }

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function BloodIncoming() {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await api.get('/blood/requests/incoming')
      setRequests(res.data.requests)
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function respond(id, action) {
    if (action === 'accept' && !window.confirm('If you accept, this student will be able to see your phone number. Continue?')) return
    setError('')
    setNotice('')
    try {
      await api.patch(`/blood/requests/${id}/respond`, { action })
      setNotice(action === 'accept' ? 'Accepted. The student can now see your phone number.' : 'Declined.')
      await load()
    } catch (err) {
      setError(getErrorMessages(err)[0])
    }
  }

  return (
    <>
      {error && <div className="alert error" role="alert">{error}</div>}
      {notice && <div className="alert ok" role="status">{notice}</div>}

      <section className="card">
        <h2 className="card-title">Requests to me</h2>
        {loading ? (
          <p>Loading...</p>
        ) : requests.length === 0 ? (
          <p className="page-sub">Nobody has asked you for blood yet. You will get a notification when someone does.</p>
        ) : (
          requests.map((r) => (
            <div className="row" key={r.id}>
              <div>
                <div className="row-title">{r.requesterName} needs {r.bloodGroup}</div>
                {r.message && <div className="row-sub">&quot;{r.message}&quot;</div>}
                <div className="row-sub">{prettyTime(r.createdAt)}</div>
              </div>
              {r.status === 'pending' ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-small" type="button" onClick={() => respond(r.id, 'accept')}>Accept</button>
                  <button className="btn btn-small btn-danger" type="button" onClick={() => respond(r.id, 'decline')}>Decline</button>
                </div>
              ) : (
                <span className={`badge ${STATUS_BADGE[r.status] || 'blue'}`}>{r.status}</span>
              )}
            </div>
          ))
        )}
      </section>
    </>
  )
}