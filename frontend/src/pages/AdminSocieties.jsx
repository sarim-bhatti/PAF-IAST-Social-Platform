import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const EMPTY = { name: '', description: '' }

export default function AdminSocieties() {
  const [societies, setSocieties] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [errors, setErrors] = useState([])
  const [loading, setLoading] = useState(true)

  // Representatives panel
  const [repSociety, setRepSociety] = useState(null)
  const [reps, setReps] = useState([])
  const [activeUsers, setActiveUsers] = useState([])
  const [pickUser, setPickUser] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await api.get('/societies', { params: { all: 1 } })
      setSocieties(res.data.societies)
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

  function startEdit(s) {
    setEditingId(s.id)
    setForm({ name: s.name, description: s.description || '' })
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
    if (form.name.trim().length < 3) {
      setErrors(['Name must be at least 3 characters.'])
      return
    }
    setErrors([])
    const body = { name: form.name.trim(), description: form.description.trim() || null }
    try {
      if (editingId) await api.patch(`/societies/${editingId}`, body)
      else await api.post('/societies', body)
      cancelEdit()
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function toggleActive(s) {
    try {
      await api.patch(`/societies/${s.id}`, { isActive: !s.isActive })
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function openReps(s) {
    setRepSociety(s)
    setPickUser('')
    setErrors([])
    try {
      const [repsRes, usersRes] = await Promise.all([
        api.get(`/societies/${s.id}/reps`),
        api.get('/admin/users', { params: { status: 'active' } }),
      ])
      setReps(repsRes.data.reps)
      setActiveUsers(usersRes.data.users)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function addRep() {
    if (!pickUser) return
    try {
      const res = await api.post(`/societies/${repSociety.id}/reps`, { userId: Number(pickUser) })
      setReps(res.data.reps)
      setPickUser('')
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function removeRep(userId) {
    try {
      const res = await api.delete(`/societies/${repSociety.id}/reps/${userId}`)
      setReps(res.data.reps)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  const repIds = new Set(reps.map((r) => r.id))
  const candidates = activeUsers.filter((u) => !repIds.has(u.id))

  return (
    <>
      <div>
        <h1 className="page-title">Manage societies</h1>
        <p className="page-sub">Create societies and choose who represents each one.</p>
      </div>

      {errors.length > 0 && (
        <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
      )}

      <form className="card" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="card-title">{editingId ? 'Edit society' : 'Add a society'}</h2>
        <label className="field"><span>Name</span>
          <input value={form.name} onChange={update('name')} placeholder="Debating Society" /></label>
        <label className="field"><span>Description (optional)</span>
          <input value={form.description} onChange={update('description')} /></label>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" type="submit">{editingId ? 'Save changes' : 'Add society'}</button>
          {editingId && <button className="btn btn-light" type="button" onClick={cancelEdit}>Cancel</button>}
        </div>
      </form>

      <section className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <p>Loading...</p>
        ) : societies.length === 0 ? (
          <p className="page-sub">No societies yet.</p>
        ) : (
          <table className="table">
            <thead><tr><th>Name</th><th>Description</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {societies.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{s.description || '-'}</td>
                  <td><span className={`badge ${s.isActive ? 'green' : 'red'}`}>{s.isActive ? 'Active' : 'Off'}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-small btn-light" type="button" onClick={() => startEdit(s)}>Edit</button>
                      <button className="btn btn-small btn-light" type="button" onClick={() => openReps(s)}>Representatives</button>
                      <button className={`btn btn-small ${s.isActive ? 'btn-danger' : ''}`} type="button" onClick={() => toggleActive(s)}>
                        {s.isActive ? 'Switch off' : 'Switch on'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {repSociety && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-head">
            <h2 className="card-title">Representatives of {repSociety.name}</h2>
            <button className="link-btn" type="button" onClick={() => setRepSociety(null)}>Close</button>
          </div>

          {reps.length === 0 ? (
            <p className="page-sub">No representatives yet.</p>
          ) : (
            reps.map((r) => (
              <div className="row" key={r.id}>
                <div>
                  <div className="row-title">{r.fullName}</div>
                  <div className="row-sub">{r.email}</div>
                </div>
                <button className="btn btn-small btn-danger" type="button" onClick={() => removeRep(r.id)}>Remove</button>
              </div>
            ))
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label className="field" style={{ minWidth: 260 }}>
              <span>Add a representative (active users only)</span>
              <select value={pickUser} onChange={(e) => setPickUser(e.target.value)}>
                <option value="">Choose a user...</option>
                {candidates.map((u) => (
                  <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>
                ))}
              </select>
            </label>
            <button className="btn" type="button" onClick={addRep} disabled={!pickUser}>Add</button>
          </div>
        </section>
      )}
    </>
  )
}