import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const EMPTY = {
  societyId: '', title: '', description: '', venue: '', startsAt: '', capacity: '',
  registrationDeadline: '', externalUrl: '', eligibility: '',
}

function prettyStart(startsAt) {
  const d = new Date(startsAt)
  return d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function ManageEvents() {
  const [events, setEvents] = useState([])
  const [societies, setSocieties] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [errors, setErrors] = useState([])
  const [loading, setLoading] = useState(true)
  const [attendeesFor, setAttendeesFor] = useState(null)
  const [attendees, setAttendees] = useState([])

  const load = useCallback(async () => {
    try {
      const [evRes, socRes] = await Promise.all([
        api.get('/events', { params: { scope: 'all' } }),
        api.get('/events/manageable-societies'),
      ])
      const mine = new Set(socRes.data.societies.map((s) => s.id))
      setSocieties(socRes.data.societies)
      setEvents(evRes.data.events.filter((e) => mine.has(e.societyId)))
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function update(field) {
    return (e) => setForm({ ...form, [field]: e.target.value })
  }

  function startEdit(ev) {
    setEditingId(ev.id)
    setForm({
      societyId: String(ev.societyId), title: ev.title, description: ev.description || '',
      venue: ev.venue, startsAt: ev.startsAt, capacity: ev.capacity === null ? '' : String(ev.capacity),
      registrationDeadline: ev.registrationDeadline || '',
      externalUrl: ev.externalUrl || '',
      eligibility: ev.eligibility || '',
    })
    setErrors([])
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(EMPTY)
    setErrors([])
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const problems = []
    if (!editingId && !form.societyId) problems.push('Please choose a society.')
    if (form.title.trim().length < 3) problems.push('Title must be at least 3 characters.')
    if (form.venue.trim().length < 2) problems.push('Venue is required.')
    if (!form.startsAt) problems.push('Please choose a start date and time.')
    if (form.capacity !== '' && (!Number.isInteger(Number(form.capacity)) || Number(form.capacity) < 1)) {
      problems.push('Capacity must be a whole number of at least 1, or left empty for unlimited.')
    }
    if (form.registrationDeadline && form.startsAt && form.registrationDeadline > form.startsAt) {
      problems.push('Registration deadline must be before the event starts.')
    }
    if (form.externalUrl.trim() && !/^https?:\/\/\S+$/.test(form.externalUrl.trim())) {
      problems.push('Registration link must start with http:// or https://')
    }
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    setErrors([])

    const body = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      venue: form.venue.trim(),
      startsAt: form.startsAt,
      capacity: form.capacity === '' ? null : Number(form.capacity),
      registrationDeadline: form.registrationDeadline || null,
      externalUrl: form.externalUrl.trim() || null,
      eligibility: form.eligibility.trim() || null,
    }
    try {
      if (editingId) await api.patch(`/events/${editingId}`, body)
      else await api.post('/events', { ...body, societyId: Number(form.societyId) })
      cancelEdit()
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function setStatus(ev, status) {
    try {
      await api.patch(`/events/${ev.id}`, { status })
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function showAttendees(ev) {
    setAttendeesFor(ev)
    try {
      const res = await api.get(`/events/${ev.id}/attendees`)
      setAttendees(res.data.attendees)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  return (
    <>
      <div>
        <h1 className="page-title">Manage events</h1>
        <p className="page-sub">Create events for your society, edit them, or cancel them. Cancelled events stay in the history.</p>
      </div>

      {societies.length === 0 && !loading && (
        <div className="alert warn" role="status">
          You are not a representative of any society yet. Ask an administrator to add you.
        </div>
      )}

      {errors.length > 0 && (
        <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
      )}

      {societies.length > 0 && (
        <form className="card" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="card-title">{editingId ? 'Edit event' : 'Create an event'}</h2>
          <div className="form-grid">
            <label className="field"><span>Society</span>
              <select value={form.societyId} onChange={update('societyId')} disabled={Boolean(editingId)}>
                <option value="">Choose...</option>
                {societies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="field"><span>Title</span>
              <input value={form.title} onChange={update('title')} placeholder="Intro to Web Dev" /></label>
            <label className="field"><span>Venue</span>
              <input value={form.venue} onChange={update('venue')} placeholder="Lecture Theatre 1" /></label>
            <label className="field"><span>Starts at (Pakistan time)</span>
              <input type="datetime-local" value={form.startsAt} onChange={update('startsAt')} /></label>
            <label className="field"><span>Capacity (empty = unlimited)</span>
              <input type="number" min="1" value={form.capacity} onChange={update('capacity')} /></label>
            <label className="field"><span>Registration deadline (optional)</span>
              <input type="datetime-local" value={form.registrationDeadline} onChange={update('registrationDeadline')} /></label>
            <label className="field"><span>Who can join (optional)</span>
              <input value={form.eligibility} onChange={update('eligibility')} placeholder="Computer Science students only" /></label>
            <label className="field"><span>External registration link (optional)</span>
              <input type="url" value={form.externalUrl} onChange={update('externalUrl')} placeholder="https://forms.gle/..." /></label>
          </div>
          {form.externalUrl.trim() && (
            <div className="row-sub">
              With an external link, students register on that website. The built-in Register button is turned off for this event.
            </div>
          )}
          <label className="field"><span>Description (optional)</span>
            <input value={form.description} onChange={update('description')} /></label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" type="submit">{editingId ? 'Save changes' : 'Create event'}</button>
            {editingId && <button className="btn btn-light" type="button" onClick={cancelEdit}>Cancel</button>}
          </div>
        </form>
      )}

      <section className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <p>Loading...</p>
        ) : events.length === 0 ? (
          <p className="page-sub">No events yet.</p>
        ) : (
          <table className="table">
            <thead><tr><th>Event</th><th>Society</th><th>When</th><th>Seats</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td>
                    {ev.title}
                    <div className="row-sub">{ev.venue}</div>
                    {ev.externalUrl && <div className="row-sub">Registration on an external website</div>}
                  </td>
                  <td>{ev.societyName}</td>
                  <td>
                    {prettyStart(ev.startsAt)}
                    {ev.registrationDeadline && <div className="row-sub">Register by {prettyStart(ev.registrationDeadline)}</div>}
                  </td>
                  <td>{ev.externalUrl ? '-' : `${ev.registeredCount}${ev.capacity !== null ? ` / ${ev.capacity}` : ''}`}</td>
                  <td><span className={`badge ${ev.status === 'published' ? 'green' : 'red'}`}>{ev.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-small btn-light" type="button" onClick={() => startEdit(ev)}>Edit</button>
                      <button className="btn btn-small btn-light" type="button" onClick={() => showAttendees(ev)}>Attendees</button>
                      {ev.status === 'published' ? (
                        <button className="btn btn-small btn-danger" type="button" onClick={() => setStatus(ev, 'cancelled')}>Cancel event</button>
                      ) : (
                        <button className="btn btn-small" type="button" onClick={() => setStatus(ev, 'published')}>Re-publish</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {attendeesFor && (
        <section className="card" style={{ overflowX: 'auto' }}>
          <div className="card-head">
            <h2 className="card-title">Attendees: {attendeesFor.title}</h2>
            <button className="link-btn" type="button" onClick={() => setAttendeesFor(null)}>Close</button>
          </div>
          {attendees.length === 0 ? (
            <p className="page-sub">Nobody has registered yet.</p>
          ) : (
            <table className="table">
              <thead><tr><th>Name</th><th>Email</th><th>Reg. no.</th></tr></thead>
              <tbody>
                {attendees.map((a) => (
                  <tr key={a.email}><td>{a.fullName}</td><td>{a.email}</td><td>{a.registrationNo || '-'}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </>
  )
}