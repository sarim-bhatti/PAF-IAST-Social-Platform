import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const STATUS_BADGE = { pending: 'amber', accepted: 'green', declined: 'red', cancelled: 'blue' }

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function BloodSent() {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [contacts, setContacts] = useState({}) // requestId -> phone, kept only while this page is open

  const load = useCallback(async () => {
    try {
      const res = await api.get('/blood/requests/sent')
      setRequests(res.data.requests)
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function cancel(id) {
    setError('')
    try {
      await api.patch(`/blood/requests/${id}/cancel`)
      await load()
    } catch (err) {
      setError(getErrorMessages(err)[0])
    }
  }

  async function showContact(id) {
    setError('')
    try {
      const res = await api.get(`/blood/requests/${id}/contact`)
      setContacts({ ...contacts, [id]: res.data.phone })
    } catch (err) {
      setError(getErrorMessages(err)[0])
    }
  }

  function hideContact(id) {
    const next = { ...contacts }
    delete next[id]
    setContacts(next)
  }

  return (
    <>
      {error && <div className="alert error" role="alert">{error}</div>}

      <section className="card">
        <h2 className="card-title">My sent requests</h2>
        <p className="row-sub" style={{ marginTop: 4 }}>
          Use the phone number only to arrange help for this request. Viewing a number is recorded in the audit log.
        </p>
        {loading ? (
          <p>Loading...</p>
        ) : requests.length === 0 ? (
          <p className="page-sub">You have not sent any request yet.</p>
        ) : (
          requests.map((r) => (
            <div className="row" key={r.id}>
              <div>
                <div className="row-title">Request for {r.bloodGroup}</div>
                {r.message && <div className="row-sub">&quot;{r.message}&quot;</div>}
                <div className="row-sub">{prettyTime(r.createdAt)}</div>
                {contacts[r.id] && (
                  <div style={{ marginTop: 6 }}>
                    <span className="badge green">Phone: <a href={`tel:${contacts[r.id]}`}>{contacts[r.id]}</a></span>
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className={`badge ${STATUS_BADGE[r.status] || 'blue'}`}>{r.status}</span>
                {r.status === 'pending' && (
                  <button className="btn btn-small btn-danger" type="button" onClick={() => cancel(r.id)}>Cancel</button>
                )}
                {r.status === 'accepted' && (contacts[r.id] ? (
                  <button className="btn btn-small btn-light" type="button" onClick={() => hideContact(r.id)}>Hide number</button>
                ) : (
                  <button className="btn btn-small" type="button" onClick={() => showContact(r.id)}>Show contact</button>
                ))}
              </div>
            </div>
          ))
        )}
      </section>
    </>
  )
}