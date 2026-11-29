import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const EMPTY = { type: 'sports', name: '', location: '', description: '', capacity: '', openHour: 8, closeHour: 22 }

export default function AdminFacilities() {
  const [facilities, setFacilities] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [errors, setErrors] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const res = await api.get('/facilities', { params: { all: 1 } })
      setFacilities(res.data.facilities)
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function update(field, isNumber = false) {
    return (e) => setForm({ ...form, [field]: isNumber ? Number(e.target.value) : e.target.value })
  }

  function startEdit(f) {
    setEditingId(f.id)
    setForm({
      type: f.type, name: f.name, location: f.location || '', description: f.description || '',
      capacity: f.capacity === null ? '' : String(f.capacity),
      openHour: f.openHour, closeHour: f.closeHour,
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
    const isLibrary = form.type === 'library_room'
    const capacityNumber = form.capacity === '' ? null : Number(form.capacity)

    const problems = []
    if (form.name.trim().length < 2) problems.push('Name must be at least 2 characters.')
    if (form.openHour >= form.closeHour) problems.push('Opening hour must be earlier than closing hour.')
    if (isLibrary && (capacityNumber === null || !Number.isInteger(capacityNumber) || capacityNumber < 1 || capacityNumber > 100)) {
      problems.push('Library rooms need a capacity between 1 and 100.')
    }
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    setErrors([])
    try {
      const body = {
        name: form.name.trim(),
        location: form.location.trim() || null,
        description: form.description.trim() || null,
        capacity: isLibrary ? capacityNumber : null,
        openHour: form.openHour,
        closeHour: form.closeHour,
      }
      if (editingId) {
        await api.patch(`/facilities/${editingId}`, body)
      } else {
        await api.post('/facilities', { ...body, type: form.type })
      }
      cancelEdit()
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function toggleActive(f) {
    try {
      await api.patch(`/facilities/${f.id}`, { isActive: !f.isActive })
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  const hours = Array.from({ length: 25 }, (_, i) => i)

  return (
    <>
      <div>
        <h1 className="page-title">Manage facilities</h1>
        <p className="page-sub">Add sports facilities and library rooms, change opening hours, or switch them off to block them.</p>
      </div>

      <form className="card" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="card-title">{editingId ? 'Edit facility' : 'Add a facility'}</h2>

        {errors.length > 0 && (
          <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
        )}

        <div className="form-grid">
          <label className="field"><span>Type</span>
            <select value={form.type} onChange={update('type')} disabled={Boolean(editingId)}>
              <option value="sports">Sports</option>
              <option value="library_room">Library room</option>
            </select>
          </label>
          <label className="field"><span>Name</span>
            <input value={form.name} onChange={update('name')} placeholder="Badminton Court 3" />
          </label>
          <label className="field"><span>Location</span>
            <input value={form.location} onChange={update('location')} placeholder="Sports Complex" />
          </label>
          {form.type === 'library_room' && (
            <label className="field"><span>Capacity (seats)</span>
              <input type="number" min="1" max="100" value={form.capacity} onChange={update('capacity')} />
            </label>
          )}
          <label className="field"><span>Opens at</span>
            <select value={form.openHour} onChange={update('openHour', true)}>
              {hours.slice(0, 24).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
            </select>
          </label>
          <label className="field"><span>Closes at</span>
            <select value={form.closeHour} onChange={update('closeHour', true)}>
              {hours.slice(1).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span>Description (optional)</span>
          <input value={form.description} onChange={update('description')} />
        </label>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" type="submit">{editingId ? 'Save changes' : 'Add facility'}</button>
          {editingId && <button className="btn btn-light" type="button" onClick={cancelEdit}>Cancel</button>}
        </div>
      </form>

      <section className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <p>Loading...</p>
        ) : facilities.length === 0 ? (
          <p className="page-sub">No facilities yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Type</th><th>Location</th><th>Seats</th><th>Hours</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {facilities.map((f) => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td>{f.type === 'sports' ? 'Sports' : 'Library room'}</td>
                  <td>{f.location || '-'}</td>
                  <td>{f.capacity ?? '-'}</td>
                  <td>{String(f.openHour).padStart(2, '0')}:00 - {String(f.closeHour).padStart(2, '0')}:00</td>
                  <td><span className={`badge ${f.isActive ? 'green' : 'red'}`}>{f.isActive ? 'Active' : 'Off'}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-small btn-light" type="button" onClick={() => startEdit(f)}>Edit</button>
                      <button className={`btn btn-small ${f.isActive ? 'btn-danger' : ''}`} type="button" onClick={() => toggleActive(f)}>
                        {f.isActive ? 'Switch off' : 'Switch on'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}