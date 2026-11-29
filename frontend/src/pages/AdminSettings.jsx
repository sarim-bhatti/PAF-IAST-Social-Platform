import { useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

export default function AdminSettings() {
  const [form, setForm] = useState({ maxDaysAhead: '', sports: '', library_room: '' })
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState([])
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    api.get('/settings/booking-rules')
      .then((res) => {
        const r = res.data.rules
        setForm({
          maxDaysAhead: String(r.maxDaysAhead),
          sports: String(r.maxPerDay.sports),
          library_room: String(r.maxPerDay.library_room),
        })
      })
      .catch((err) => setErrors(getErrorMessages(err)))
      .finally(() => setLoading(false))
  }, [])

  function update(field) {
    return (e) => { setForm({ ...form, [field]: e.target.value }); setSaved(false) }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const days = Number(form.maxDaysAhead)
    const sports = Number(form.sports)
    const library = Number(form.library_room)

    const problems = []
    if (!Number.isInteger(days) || days < 1 || days > 60) problems.push('Days ahead must be a whole number from 1 to 60.')
    if (!Number.isInteger(sports) || sports < 1 || sports > 8) problems.push('Sports slots per day must be a whole number from 1 to 8.')
    if (!Number.isInteger(library) || library < 1 || library > 8) problems.push('Library slots per day must be a whole number from 1 to 8.')
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    setErrors([])
    try {
      await api.put('/settings/booking-rules', {
        maxDaysAhead: days,
        maxPerDay: { sports, library_room: library },
      })
      setSaved(true)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  return (
    <>
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="page-sub">Booking rules for sports facilities and library rooms. Changes apply to new bookings straight away.</p>
      </div>

      {errors.length > 0 && (
        <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
      )}
      {saved && <div className="alert ok" role="status">Settings saved.</div>}

      {loading ? (
        <p>Loading...</p>
      ) : (
        <form className="card" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 520 }}>
          <h2 className="card-title">Booking rules</h2>
          <label className="field"><span>How many days ahead can students book?</span>
            <input type="number" min="1" max="60" value={form.maxDaysAhead} onChange={update('maxDaysAhead')} />
          </label>
          <label className="field"><span>Sports slots per student per day</span>
            <input type="number" min="1" max="8" value={form.sports} onChange={update('sports')} />
          </label>
          <label className="field"><span>Library room slots per student per day</span>
            <input type="number" min="1" max="8" value={form.library_room} onChange={update('library_room')} />
          </label>
          <div><button className="btn" type="submit">Save settings</button></div>
        </form>
      )}
    </>
  )
}