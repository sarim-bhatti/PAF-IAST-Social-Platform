import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const EMPTY = { societyId: '', title: '', body: '' }

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function ManageAnnouncements() {
  const [items, setItems] = useState([])
  const [societies, setSocieties] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [errors, setErrors] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const [annRes, socRes] = await Promise.all([
        api.get('/announcements'),
        api.get('/events/manageable-societies'),
      ])
      const mine = new Set(socRes.data.societies.map((s) => s.id))
      setSocieties(socRes.data.societies)
      setItems(annRes.data.announcements.filter((a) => mine.has(a.societyId)))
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

  function startEdit(a) {
    setEditingId(a.id)
    setForm({ societyId: String(a.societyId), title: a.title, body: a.body })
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
    if (form.body.trim().length < 3) problems.push('Message must be at least 3 characters.')
    if (form.body.length > 1000) problems.push('Message is too long (1000 characters at most).')
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    setErrors([])

    const body = { title: form.title.trim(), body: form.body.trim() }
    try {
      if (editingId) await api.patch(`/announcements/${editingId}`, body)
      else await api.post('/announcements', { ...body, societyId: Number(form.societyId) })
      cancelEdit()
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function handleDelete(a) {
    if (!window.confirm(`Delete the announcement "${a.title}"?`)) return
    setErrors([])
    try {
      await api.delete(`/announcements/${a.id}`)
      if (editingId === a.id) cancelEdit()
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  return (
    <>
      <div>
        <h1 className="page-title">Manage announcements</h1>
        <p className="page-sub">Post news for your society. Every student can read it on the Societies &amp; Events page.</p>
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
          <h2 className="card-title">{editingId ? 'Edit announcement' : 'Post an announcement'}</h2>
          <div className="form-grid">
            <label className="field"><span>Society</span>
              <select value={form.societyId} onChange={update('societyId')} disabled={Boolean(editingId)}>
                <option value="">Choose...</option>
                {societies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="field"><span>Title</span>
              <input value={form.title} onChange={update('title')} maxLength={150} placeholder="New members welcome" /></label>
          </div>
          <label className="field"><span>Message ({form.body.length}/1000)</span>
            <textarea value={form.body} onChange={update('body')} maxLength={1000} rows={4}
                      style={{ width: '100%', font: 'inherit', padding: 10, borderRadius: 8, border: '1px solid #D5DCE6', boxSizing: 'border-box' }} />
          </label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" type="submit">{editingId ? 'Save changes' : 'Post announcement'}</button>
            {editingId && <button className="btn btn-light" type="button" onClick={cancelEdit}>Cancel</button>}
          </div>
        </form>
      )}

      <section className="card">
        {loading ? (
          <p>Loading...</p>
        ) : items.length === 0 ? (
          <p className="page-sub">No announcements yet.</p>
        ) : (
          items.map((a) => (
            <div className="row" key={a.id}>
              <div>
                <div className="row-title">{a.title}</div>
                <div className="row-sub">{a.societyName} · {prettyTime(a.createdAt)}</div>
                <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', marginTop: 4 }}>{a.body}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-small btn-light" type="button" onClick={() => startEdit(a)}>Edit</button>
                <button className="btn btn-small btn-danger" type="button" onClick={() => handleDelete(a)}>Delete</button>
              </div>
            </div>
          ))
        )}
      </section>
    </>
  )
}