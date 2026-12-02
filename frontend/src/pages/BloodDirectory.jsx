import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

export default function BloodDirectory({ onRequestSent }) {
  const [group, setGroup] = useState('')
  const [donors, setDonors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [openId, setOpenId] = useState(null) // donor whose message box is open
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/blood/donors', { params: group ? { group } : {} })
      setDonors(res.data.donors)
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setLoading(false)
    }
  }, [group])

  useEffect(() => { load() }, [load])

  function openForm(id) {
    setError('')
    setNotice('')
    setMessage('')
    setOpenId(id)
  }

  async function send(e) {
    e.preventDefault()
    if (message.trim().length > 200) {
      setError('Message must be at most 200 characters.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.post('/blood/requests', { donorId: openId, message: message.trim() || null })
      setNotice('Request sent. You will get a notification when the donor answers.')
      setOpenId(null)
      await load()
      if (onRequestSent) onRequestSent()
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {error && <div className="alert error" role="alert">{error}</div>}
      {notice && <div className="alert ok" role="status">{notice}</div>}

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="card-title">Find a donor</h2>
        <p className="row-sub" style={{ margin: 0 }}>
          To protect donors, names and phone numbers are not shown. Send a request: if a donor accepts,
          you will be able to see their phone number. You can send up to 3 requests in 24 hours.
        </p>

        <label className="field" style={{ maxWidth: 240 }}>
          <span>Blood group</span>
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">All groups</option>
            {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>

        {loading ? (
          <p>Loading...</p>
        ) : donors.length === 0 ? (
          <p className="page-sub">No available donors for this group right now.</p>
        ) : (
          donors.map((d, index) => (
            <div key={d.id}>
              <div className="row">
                <div>
                  <div className="row-title">Donor {index + 1} <span className="badge blue">{d.bloodGroup}</span></div>
                  <div className="row-sub">Available</div>
                </div>
                {d.hasPendingRequest ? (
                  <span className="badge amber">Request pending</span>
                ) : (
                  <button className="btn btn-small" type="button" onClick={() => openForm(d.id)}>Send request</button>
                )}
              </div>

              {openId === d.id && (
                <form onSubmit={send} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 0 14px' }}>
                  <label className="field"><span>Short message (optional, up to 200 characters)</span>
                    <input value={message} maxLength={200} placeholder="Need O+ for a relative at ..."
                           onChange={(e) => setMessage(e.target.value)} />
                  </label>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button className="btn btn-small" type="submit" disabled={busy}>{busy ? 'Sending...' : 'Send'}</button>
                    <button className="btn btn-small btn-light" type="button" onClick={() => setOpenId(null)}>Cancel</button>
                  </div>
                </form>
              )}
            </div>
          ))
        )}
      </section>
    </>
  )
}