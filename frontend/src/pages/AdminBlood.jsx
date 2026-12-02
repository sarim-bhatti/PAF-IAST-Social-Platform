import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const DONOR_BADGE = { active: 'green', withdrawn: 'blue', removed: 'red' }
const REQUEST_BADGE = { pending: 'amber', accepted: 'green', declined: 'red', cancelled: 'blue' }

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function AdminBlood() {
  const [tab, setTab] = useState('donors')
  const [donors, setDonors] = useState([])
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const [d, r] = await Promise.all([
        api.get('/blood/admin/donors'),
        api.get('/blood/admin/requests'),
      ])
      setDonors(d.data.donors)
      setRequests(r.data.requests)
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function remove(donor) {
    if (!window.confirm(`Remove ${donor.fullName} from the donor list? Their phone number will be erased and they cannot register again.`)) return
    setError('')
    setNotice('')
    try {
      await api.patch(`/blood/admin/donors/${donor.id}/remove`)
      setNotice('Donor removed.')
      await load()
    } catch (err) {
      setError(getErrorMessages(err)[0])
    }
  }

  return (
    <>
      <div>
        <h1 className="page-title">Blood donors (admin)</h1>
        <p className="page-sub">
          Names and emails are shown here for moderation. Phone numbers are never shown to administrators.
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {notice && <div className="alert ok" role="status">{notice}</div>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className={tab === 'donors' ? 'btn btn-small' : 'btn btn-small btn-light'}
                onClick={() => setTab('donors')}>Donors ({donors.length})</button>
        <button type="button" className={tab === 'requests' ? 'btn btn-small' : 'btn btn-small btn-light'}
                onClick={() => setTab('requests')}>Requests ({requests.length})</button>
      </div>

      <section className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <p>Loading...</p>
        ) : tab === 'donors' ? (
          donors.length === 0 ? (
            <p className="page-sub">No donors yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr><th>Name</th><th>Email</th><th>Group</th><th>Available</th><th>Status</th><th>Joined</th><th>Action</th></tr>
              </thead>
              <tbody>
                {donors.map((d) => (
                  <tr key={d.id}>
                    <td>{d.fullName}</td>
                    <td>{d.email}</td>
                    <td><span className="badge blue">{d.bloodGroup}</span></td>
                    <td>{d.isAvailable ? 'Yes' : 'No'}</td>
                    <td><span className={`badge ${DONOR_BADGE[d.status] || 'blue'}`}>{d.status}</span></td>
                    <td>{prettyTime(d.createdAt)}</td>
                    <td>
                      {d.status !== 'removed' && (
                        <button className="btn btn-small btn-danger" type="button" onClick={() => remove(d)}>Remove</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : requests.length === 0 ? (
          <p className="page-sub">No requests yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>When</th><th>Requested by</th><th>Donor</th><th>Group</th><th>Status</th></tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{prettyTime(r.createdAt)}</td>
                  <td>{r.requesterName}</td>
                  <td>{r.donorName}</td>
                  <td><span className="badge blue">{r.bloodGroup}</span></td>
                  <td><span className={`badge ${REQUEST_BADGE[r.status] || 'blue'}`}>{r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}