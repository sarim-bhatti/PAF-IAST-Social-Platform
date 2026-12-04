import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { todayInPakistan, prettyDate } from '../utils/dates.js'

const pad = (h) => String(h).padStart(2, '0')

export default function ManageBlocks() {
  const [facilities, setFacilities] = useState([])
  const [blocks, setBlocks] = useState([])
  const [form, setForm] = useState({ facilityId: '', date: todayInPakistan(), startHour: '', endHour: '', reason: '' })
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const [f, b] = await Promise.all([api.get('/facilities'), api.get('/blocks')])
      setFacilities(f.data.facilities)
      setBlocks(b.data.blocks)
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const facility = facilities.find((f) => String(f.id) === form.facilityId)

  function update(field) {
    return (e) => setForm({ ...form, [field]: e.target.value })
  }

  function chooseFacility(e) {
    const id = e.target.value
    const f = facilities.find((x) => String(x.id) === id)
    setForm({ ...form, facilityId: id, startHour: f ? String(f.openHour) : '', endHour: f ? String(f.closeHour) : '' })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setNotice('')
    const problems = []
    if (!form.facilityId) problems.push('Please choose a facility.')
    if (!form.date) problems.push('Please choose a date.')
    if (form.startHour === '' || form.endHour === '') problems.push('Please choose the hours.')
    else if (Number(form.startHour) >= Number(form.endHour)) problems.push('The end hour must be after the start hour.')
    if (form.reason.trim().length < 3) problems.push('Please write a short reason.')
    if (problems.length > 0) { setErrors(problems); return }
    setErrors([])
    try {
      const res = await api.post('/blocks', {
        facilityId: Number(form.facilityId),
        date: form.date,
        startHour: Number(form.startHour),
        endHour: Number(form.endHour),
        reason: form.reason.trim(),
      })
      const n = res.data.cancelledBookings
      setNotice(n === 0 ? 'The hours are blocked.' : `The hours are blocked. ${n} booking${n === 1 ? ' was' : 's were'} cancelled and the student${n === 1 ? ' was' : 's were'} told.`)
      setForm({ ...form, reason: '' })
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function handleRemove(block) {
    if (!window.confirm('Remove this block? The hours become bookable again.')) return
    setErrors([])
    setNotice('')
    try {
      await api.delete(`/blocks/${block.id}`)
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  const hourOptions = facility
    ? Array.from({ length: facility.closeHour - facility.openHour + 1 }, (_, i) => facility.openHour + i)
    : []

  return (
    <>
      <div>
        <h1 className="page-title">Block hours</h1>
        <p className="page-sub">Close a facility for maintenance, an event or an exam. Students cannot book those hours, and bookings already inside them are cancelled.</p>
      </div>

      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}
      {notice && <div className="alert warn" role="status">{notice}</div>}

      <form className="card" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="card-title">New block</h2>
        <div className="form-grid">
          <label className="field"><span>Facility</span>
            <select value={form.facilityId} onChange={chooseFacility}>
              <option value="">Choose...</option>
              {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Date</span>
            <input type="date" min={todayInPakistan()} value={form.date} onChange={update('date')} /></label>
          <label className="field"><span>From</span>
            <select value={form.startHour} onChange={update('startHour')} disabled={!facility}>
              <option value="">Choose...</option>
              {hourOptions.slice(0, -1).map((h) => <option key={h} value={h}>{pad(h)}:00</option>)}
            </select>
          </label>
          <label className="field"><span>Until</span>
            <select value={form.endHour} onChange={update('endHour')} disabled={!facility}>
              <option value="">Choose...</option>
              {hourOptions.slice(1).map((h) => <option key={h} value={h}>{pad(h)}:00</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span>Reason (students will see it)</span>
          <input value={form.reason} onChange={update('reason')} maxLength={150} placeholder="Floor repair" /></label>
        <div><button className="btn" type="submit">Block these hours</button></div>
      </form>

      <section className="card">
        <h2 className="card-title">Upcoming blocks</h2>
        {loading ? (
          <p>Loading...</p>
        ) : blocks.length === 0 ? (
          <p className="page-sub">No blocks right now.</p>
        ) : (
          blocks.map((b) => (
            <div className="row" key={b.id}>
              <div>
                <div className="row-title">{b.facilityName}</div>
                <div className="row-sub">{prettyDate(b.date)} · {pad(b.startHour)}:00 to {pad(b.endHour)}:00</div>
                <div className="row-sub">{b.reason} · by {b.createdByName}</div>
              </div>
              <button className="btn btn-small btn-light" type="button" onClick={() => handleRemove(b)}>Remove</button>
            </div>
          ))
        )}
      </section>
    </>
  )
}
