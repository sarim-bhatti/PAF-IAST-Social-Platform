import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const STATUS_BADGE = { open: 'green', closed: 'amber', completed: 'blue', cancelled: 'red' }
const REQUEST_BADGE = { requested: 'amber', accepted: 'green', declined: 'red', cancelled: 'red' }
const STATUS_TEXT = {
  open: 'Open: students can still ask for a seat.',
  closed: 'Closed: no new requests.',
  completed: 'The ride is over.',
  cancelled: 'This ride was cancelled.',
}

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

function RideDetail({ rideId, canAct, onChanged, onClose }) {
  const [ride, setRide] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [contactNote, setContactNote] = useState('')
  const [reporting, setReporting] = useState(false)
  const [reason, setReason] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/carpool/rides/${rideId}`)
      setRide(res.data.ride)
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setLoading(false)
    }
  }, [rideId])

  useEffect(() => {
    setLoading(true)
    setErrors([])
    setNotice('')
    setReporting(false)
    load()
  }, [load])

  async function run(job, doneText = '') {
    setErrors([])
    setNotice('')
    setBusy(true)
    try {
      await job()
      if (doneText) setNotice(doneText)
      await load()
      onChanged()
    } catch (err) {
      setErrors(getErrorMessages(err))
      await load()
    } finally {
      setBusy(false)
    }
  }

  function askForSeat() {
    run(() => api.post(`/carpool/rides/${rideId}/requests`, { contactNote: contactNote.trim() || null }), 'Request sent. The driver will answer.')
  }

  function cancelSeat() {
    if (!window.confirm('Cancel your seat on this ride?')) return
    run(() => api.delete(`/carpool/rides/${rideId}/requests/me`))
  }

  function decide(request, action) {
    run(() => api.patch(`/carpool/rides/${rideId}/requests/${request.id}`, { action }))
  }

  function changeStatus(action) {
    if (action === 'cancel' && !window.confirm('Cancel this ride? Everyone who asked for a seat will be told.')) return
    run(() => api.patch(`/carpool/rides/${rideId}/status`, { action }))
  }

  async function sendReport() {
    if (reason.trim().length < 5) { setErrors(['Please tell us what is wrong (at least 5 characters).']); return }
    await run(async () => {
      await api.post(`/carpool/rides/${rideId}/report`, { reason: reason.trim() })
      setReporting(false)
      setReason('')
    }, 'Thank you. An administrator will look at your report.')
  }

  if (loading) return <section className="card"><p>Loading...</p></section>
  if (!ride) {
    return (
      <section className="card">
        {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}
        <button className="btn btn-light" type="button" onClick={onClose}>Back</button>
      </section>
    )
  }

  const live = ride.status === 'open' || ride.status === 'closed'
  const myStatus = ride.myStatus
  const asking = myStatus === 'requested' || myStatus === 'accepted'

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 className="card-title">
          {ride.origin} to {ride.destination}{' '}
          <span className={`badge ${STATUS_BADGE[ride.status]}`}>{ride.status}</span>
          {ride.isDriver && <span className="badge blue" style={{ marginLeft: 6 }}>You are the driver</span>}
          {!ride.isDriver && myStatus && <span className={`badge ${REQUEST_BADGE[myStatus]}`} style={{ marginLeft: 6 }}>Your request: {myStatus}</span>}
        </h2>
        <button className="link-btn" type="button" onClick={onClose}>Close</button>
      </div>

      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}
      {notice && <div className="alert warn" role="status">{notice}</div>}

      <div className="row-sub">{STATUS_TEXT[ride.status]}</div>
      <div className="row-sub">Leaves: {prettyTime(ride.departAt)}</div>
      <div className="row-sub">Meeting point: {ride.meetingPoint}</div>
      <div className="row-sub">Driver: {ride.driverName}</div>
      <div className="row-sub">{ride.acceptedCount} of {ride.seats} seats taken · {ride.seatsLeft} left</div>
      {ride.costShare !== null && (
        <div className="row-sub">About Rs. {ride.costShare} per person for fuel. For information only: you pay the driver directly, never in advance.</div>
      )}
      {ride.note && <div className="row-sub">Note: {ride.note}</div>}
      {ride.contactNote && <div className="row-sub">Driver contact note: <strong>{ride.contactNote}</strong></div>}

      {/* A passenger */}
      {!ride.isDriver && ride.status === 'open' && (!myStatus || myStatus === 'cancelled') && (
        ride.seatsLeft === 0 ? (
          <div className="alert warn" role="status">This ride is full.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 480 }}>
            <label className="field"><span>Contact note for the driver (optional, only the driver sees it)</span>
              <input value={contactNote} maxLength={80} onChange={(e) => setContactNote(e.target.value)} placeholder="Share only what you are comfortable with" /></label>
            <div><button className="btn" type="button" disabled={busy || !canAct} onClick={askForSeat}>{busy ? 'Please wait...' : 'Ask for a seat'}</button></div>
          </div>
        )
      )}
      {!ride.isDriver && asking && live && (
        <div><button className="btn btn-light" type="button" disabled={busy} onClick={cancelSeat}>Cancel my seat</button></div>
      )}
      {!ride.isDriver && myStatus === 'declined' && <div className="row-sub">The driver could not take you on this ride.</div>}

      {/* The driver */}
      {ride.isDriver && (
        <div>
          <div className="stat-label" style={{ marginBottom: 6 }}>People who asked for a seat (only you can see this)</div>
          {(ride.requests || []).length === 0 ? (
            <div className="row-sub">Nobody yet.</div>
          ) : (
            ride.requests.map((r) => (
              <div className="row" key={r.id}>
                <div>
                  <div className="row-title">{r.fullName} <span className={`badge ${REQUEST_BADGE[r.status]}`}>{r.status}</span></div>
                  {r.contactNote && <div className="row-sub">Contact note: {r.contactNote}</div>}
                </div>
                {r.status === 'requested' && live && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-small" type="button" disabled={busy} onClick={() => decide(r, 'accept')}>Accept</button>
                    <button className="btn btn-small btn-light" type="button" disabled={busy} onClick={() => decide(r, 'decline')}>Decline</button>
                  </div>
                )}
              </div>
            ))
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
            {ride.status === 'open' && <button className="btn btn-light" type="button" disabled={busy} onClick={() => changeStatus('close')}>Close to new requests</button>}
            {ride.status === 'closed' && <button className="btn" type="button" disabled={busy} onClick={() => changeStatus('complete')}>Mark as completed</button>}
            {live && <button className="btn btn-danger" type="button" disabled={busy} onClick={() => changeStatus('cancel')}>Cancel ride</button>}
          </div>
        </div>
      )}

      <div className="alert warn" role="note">
        Stay safe: meet at the campus meeting point, tell a friend about the trip, and never pay in advance. This platform does not check
        licences or insurance, and it is not an official PAF-IAST service.
      </div>

      {!ride.isDriver && (
        reporting ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 480 }}>
            <label className="field"><span>What is wrong with this ride?</span>
              <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-small btn-danger" type="button" disabled={busy} onClick={sendReport}>Send report</button>
              <button className="btn btn-small btn-light" type="button" onClick={() => { setReporting(false); setReason('') }}>Cancel</button>
            </div>
          </div>
        ) : (
          <div><button className="link-btn" type="button" onClick={() => setReporting(true)}>Report this ride</button></div>
        )
      )}
    </section>
  )
}

const EMPTY_OFFER = {
  origin: '', destination: '', meetingPoint: '', departAt: '', seats: '3',
  costShare: '', note: '', contactNote: '', licenceDeclared: false,
}

function OfferRide({ canAct, onCreated }) {
  const [form, setForm] = useState(EMPTY_OFFER)
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)

  function set(field) {
    return (e) => setForm({ ...form, [field]: e.target.value })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const problems = []
    if (form.origin.trim().length < 2) problems.push('Starting place is required.')
    if (form.destination.trim().length < 2) problems.push('Destination is required.')
    if (form.meetingPoint.trim().length < 2) problems.push('Meeting point is required.')
    if (!form.departAt) problems.push('Please choose the departure time.')
    if (form.costShare !== '' && (!Number.isInteger(Number(form.costShare)) || Number(form.costShare) < 0)) {
      problems.push('Cost must be a whole number of rupees, or left empty.')
    }
    if (!form.licenceDeclared) problems.push('You must confirm that you have a valid licence and a legal vehicle.')
    if (problems.length > 0) { setErrors(problems); return }
    setErrors([])
    setBusy(true)
    try {
      const res = await api.post('/carpool/rides', {
        origin: form.origin.trim(),
        destination: form.destination.trim(),
        meetingPoint: form.meetingPoint.trim(),
        departAt: form.departAt,
        seats: Number(form.seats),
        costShare: form.costShare === '' ? null : Number(form.costShare),
        note: form.note.trim() || null,
        contactNote: form.contactNote.trim() || null,
        licenceDeclared: true,
      })
      setForm(EMPTY_OFFER)
      onCreated(res.data.ride.id)
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 className="card-title">Offer a ride</h2>
      <p className="page-sub">You can have one open ride at a time. The departure can be at most 14 days away. Passengers need your approval before they get a seat.</p>
      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}

      <div className="form-grid">
        <label className="field"><span>From</span>
          <input value={form.origin} onChange={set('origin')} placeholder="PAF-IAST campus" /></label>
        <label className="field"><span>To</span>
          <input value={form.destination} onChange={set('destination')} placeholder="Rawalpindi Saddar" /></label>
        <label className="field"><span>Meeting point</span>
          <input value={form.meetingPoint} onChange={set('meetingPoint')} placeholder="Main gate" /></label>
        <label className="field"><span>Leaves at (Pakistan time)</span>
          <input type="datetime-local" value={form.departAt} onChange={set('departAt')} /></label>
        <label className="field"><span>Free seats for passengers</span>
          <select value={form.seats} onChange={set('seats')}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="field"><span>Fuel share per person, Rs. (optional)</span>
          <input type="number" min="0" value={form.costShare} onChange={set('costShare')} /></label>
      </div>
      <label className="field"><span>Note (optional)</span>
        <input value={form.note} maxLength={200} onChange={set('note')} placeholder="Leaving right after the last class" /></label>
      <label className="field"><span>Contact note (optional, shown only to passengers you accept)</span>
        <input value={form.contactNote} maxLength={80} onChange={set('contactNote')} placeholder="Share only what you are comfortable with" /></label>

      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14 }}>
        <input type="checkbox" checked={form.licenceDeclared} onChange={(e) => setForm({ ...form, licenceDeclared: e.target.checked })} />
        <span>I confirm that I have a valid driving licence and that my vehicle is legal to use on the road.</span>
      </label>

      <div><button className="btn" type="submit" disabled={busy || !canAct}>{busy ? 'Please wait...' : 'Offer this ride'}</button></div>
    </form>
  )
}

function RideCard({ ride, onOpen }) {
  return (
    <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span className="badge blue">{ride.origin} to {ride.destination}</span>
        <span className={`badge ${STATUS_BADGE[ride.status]}`}>{ride.status}</span>
      </div>
      <div className="row-sub">Leaves: {prettyTime(ride.departAt)}</div>
      <div className="row-sub">Meeting point: {ride.meetingPoint}</div>
      <div className="row-sub">Driver: {ride.driverName}</div>
      <div className="row-sub">
        {ride.acceptedCount} of {ride.seats} seats taken
        {ride.status === 'open' ? ` · ${ride.seatsLeft} left` : ''}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {ride.isDriver && <span className="badge blue">You are the driver</span>}
        {!ride.isDriver && ride.myStatus && <span className={`badge ${REQUEST_BADGE[ride.myStatus]}`}>Your request: {ride.myStatus}</span>}
      </div>
      <div><button className="btn btn-small" type="button" onClick={() => onOpen(ride.id)}>{ride.isDriver || ride.myStatus ? 'View' : 'View and ask'}</button></div>
    </article>
  )
}

const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }

export default function Transport() {
  const { user } = useAuth()
  const canAct = user.isVerified && user.status === 'active'

  const [tab, setTab] = useState('open') // 'open' | 'mine' | 'offer'
  const [openRides, setOpenRides] = useState([])
  const [myRides, setMyRides] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState([])

  const loadLists = useCallback(async () => {
    try {
      const [o, m] = await Promise.all([api.get('/carpool/rides'), api.get('/carpool/rides/mine')])
      setOpenRides(o.data.rides)
      setMyRides(m.data.rides)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    loadLists().finally(() => setLoading(false))
  }, [loadLists])

  function handleCreated(id) {
    loadLists()
    setTab('mine')
    setSelectedId(id)
  }

  function go(next) {
    setTab(next)
    setSelectedId(null)
  }

  const list = tab === 'open' ? openRides : myRides

  return (
    <>
      <div>
        <h1 className="page-title">Transport</h1>
        <p className="page-sub">Share a ride with other students. The platform handles no money and never shows anyone's live location.</p>
      </div>

      <div className="alert warn" role="note">
        Student-built, not an official PAF-IAST service. Rides are arranged by students themselves. Meet at the campus meeting
        point and tell a friend about your trip.
      </div>

      {!canAct && (
        <div className="alert warn" role="status">
          Your account is waiting for verification by an administrator. You can look around now and take part once you are verified.
        </div>
      )}

      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className={`btn ${tab === 'open' ? '' : 'btn-light'}`} type="button" onClick={() => go('open')}>Open rides</button>
        <button className={`btn ${tab === 'mine' ? '' : 'btn-light'}`} type="button" onClick={() => go('mine')}>My rides</button>
        <button className={`btn ${tab === 'offer' ? '' : 'btn-light'}`} type="button" onClick={() => go('offer')}>Offer a ride</button>
      </div>

      {tab === 'offer' ? (
        <OfferRide canAct={canAct} onCreated={handleCreated} />
      ) : (
        <>
          {selectedId && (
            <RideDetail rideId={selectedId} canAct={canAct} onChanged={loadLists} onClose={() => setSelectedId(null)} />
          )}
          {loading ? (
            <p>Loading...</p>
          ) : list.length === 0 ? (
            <section className="card">
              <p className="page-sub">
                {tab === 'open' ? 'No open rides right now. Offer one!' : 'You have no rides yet.'}
              </p>
            </section>
          ) : (
            <div style={gridStyle}>
              {list.map((r) => <RideCard key={r.id} ride={r} onOpen={setSelectedId} />)}
            </div>
          )}
        </>
      )}
    </>
  )
}