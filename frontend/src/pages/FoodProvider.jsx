import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const STATUS_BADGE = { open: 'green', closed: 'amber', confirmed: 'blue', completed: 'green', cancelled: 'red' }
const PROVIDER_BADGE = { pending: 'amber', approved: 'green', rejected: 'red', suspended: 'red' }

function prettyCutoff(value) {
  return new Date(value).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function FoodProvider() {
  const { user } = useAuth()
  const canUse = user.isVerified && user.status === 'active'

  const [loading, setLoading] = useState(true)
  const [provider, setProvider] = useState(null)
  const [form, setForm] = useState({ displayName: '', description: '', pickupPoint: '' })
  const [items, setItems] = useState([])
  const [itemForm, setItemForm] = useState({ name: '', description: '', price: '' })
  const [groups, setGroups] = useState([])
  const [orders, setOrders] = useState(null) // { group, members }
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')

  const approved = provider && provider.status === 'approved'

  const loadAll = useCallback(async () => {
    try {
      const res = await api.get('/food/provider/me')
      const p = res.data.provider
      setProvider(p)
      if (p) setForm({ displayName: p.displayName, description: p.description || '', pickupPoint: p.pickupPoint })
      if (p && p.status === 'approved') {
        const [i, g] = await Promise.all([api.get('/food/provider/items'), api.get('/food/provider/groups')])
        setItems(i.data.items)
        setGroups(g.data.groups)
      }
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { if (canUse) loadAll(); else setLoading(false) }, [canUse, loadAll])

  function reset() {
    setErrors([])
    setNotice('')
  }

  async function saveProvider(e) {
    e.preventDefault()
    reset()
    const problems = []
    if (form.displayName.trim().length < 2) problems.push('Kitchen name must be at least 2 characters.')
    if (form.pickupPoint.trim().length < 2) problems.push('Pickup point is required.')
    if (problems.length > 0) { setErrors(problems); return }
    try {
      await api.put('/food/provider/me', {
        displayName: form.displayName.trim(),
        description: form.description.trim() || null,
        pickupPoint: form.pickupPoint.trim(),
      })
      setNotice(provider ? 'Details saved.' : 'Application sent. A coordinator will review it.')
      await loadAll()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function addItem(e) {
    e.preventDefault()
    reset()
    const price = itemForm.price.trim()
    const problems = []
    if (itemForm.name.trim().length < 2) problems.push('Item name must be at least 2 characters.')
    if (price !== '' && (!Number.isInteger(Number(price)) || Number(price) < 0)) {
      problems.push('Price must be a whole number of rupees, or left empty.')
    }
    if (problems.length > 0) { setErrors(problems); return }
    try {
      await api.post('/food/provider/items', {
        name: itemForm.name.trim(),
        description: itemForm.description.trim() || null,
        price: price === '' ? null : Number(price),
      })
      setItemForm({ name: '', description: '', price: '' })
      await loadAll()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function toggleItem(item) {
    reset()
    try {
      await api.patch(`/food/provider/items/${item.id}`, { isAvailable: !item.isAvailable })
      await loadAll()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function changeGroup(group, action) {
    if (action === 'cancel' && !window.confirm(`Cancel "${group.title}"? The members will be told.`)) return
    reset()
    try {
      await api.patch(`/food/groups/${group.id}/status`, { action })
      setNotice(`"${group.title}": ${action} done.`)
      setOrders(null)
      await loadAll()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function showOrders(group) {
    reset()
    try {
      const res = await api.get(`/food/groups/${group.id}/orders`)
      setOrders(res.data)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  if (!canUse) {
    return (
      <>
        <h1 className="page-title">My kitchen</h1>
        <div className="alert warn" role="status">Your account must be verified by an administrator first.</div>
      </>
    )
  }

  return (
    <>
      <div>
        <h1 className="page-title">My kitchen</h1>
        <p className="page-sub">Cook for group orders of up to 6 students. The platform does not handle any money: students pay you directly.</p>
      </div>

      <div className="alert warn" role="note">
        Student-built project, not an official PAF-IAST service. Food is made by individuals. Keep your kitchen clean and
        tell students about the ingredients when they ask.
      </div>

      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}
      {notice && <div className="alert ok" role="status">{notice}</div>}

      {loading ? (
        <p>Loading...</p>
      ) : (
        <>
          {provider && (
            <div className={`alert ${provider.status === 'approved' ? 'ok' : 'warn'}`} role="status">
              Status: <span className={`badge ${PROVIDER_BADGE[provider.status] || 'blue'}`}>{provider.status}</span>{' '}
              {provider.status === 'pending' && 'Waiting for a coordinator to review your application.'}
              {provider.status === 'rejected' && 'Your application was not accepted. You can edit it and send it again.'}
              {provider.status === 'suspended' && 'Your kitchen is suspended. Please contact the coordinator.'}
            </div>
          )}

          {(!provider || provider.status !== 'suspended') && (
            <form className="card" onSubmit={saveProvider} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560 }}>
              <h2 className="card-title">{provider ? 'Kitchen details' : 'Apply to become a provider'}</h2>
              <label className="field"><span>Kitchen name</span>
                <input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></label>
              <label className="field"><span>About your food (optional)</span>
                <input value={form.description} maxLength={300} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
              <label className="field"><span>Pickup point</span>
                <input value={form.pickupPoint} placeholder="Hostel gate" onChange={(e) => setForm({ ...form, pickupPoint: e.target.value })} /></label>
              <div><button className="btn" type="submit">{provider ? 'Save details' : 'Send application'}</button></div>
            </form>
          )}

          {approved && (
            <>
              <form className="card" onSubmit={addItem} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <h2 className="card-title">Add a menu item</h2>
                <div className="form-grid">
                  <label className="field"><span>Item name</span>
                    <input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} /></label>
                  <label className="field"><span>Price in rupees (optional)</span>
                    <input type="number" min="0" step="1" value={itemForm.price} onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })} /></label>
                </div>
                <label className="field"><span>Short description and ingredients (optional)</span>
                  <input value={itemForm.description} maxLength={200} onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })} /></label>
                <div><button className="btn" type="submit">Add item</button></div>
              </form>

              <section className="card" style={{ overflowX: 'auto' }}>
                <h2 className="card-title">My menu</h2>
                {items.length === 0 ? (
                  <p className="page-sub">No items yet.</p>
                ) : (
                  <table className="table">
                    <thead><tr><th>Item</th><th>Price</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {items.map((i) => (
                        <tr key={i.id}>
                          <td>{i.name}{i.description && <div className="row-sub">{i.description}</div>}</td>
                          <td>{i.price === null ? '-' : `Rs. ${i.price}`}</td>
                          <td><span className={`badge ${i.isAvailable ? 'green' : 'red'}`}>{i.isAvailable ? 'Available' : 'Not available'}</span></td>
                          <td>
                            <button className={`btn btn-small ${i.isAvailable ? 'btn-danger' : ''}`} type="button" onClick={() => toggleItem(i)}>
                              {i.isAvailable ? 'Mark unavailable' : 'Mark available'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section className="card">
                <h2 className="card-title">Group orders for my kitchen</h2>
                {groups.length === 0 ? (
                  <p className="page-sub">No groups yet. Students create groups from the Home food page.</p>
                ) : (
                  groups.map((g) => (
                    <div className="row" key={g.id}>
                      <div>
                        <div className="row-title">{g.title} <span className={`badge ${STATUS_BADGE[g.status] || 'blue'}`}>{g.status}</span></div>
                        <div className="row-sub">{g.memberCount} of {g.maxMembers} people · pickup: {g.pickupPoint}</div>
                        <div className="row-sub">Orders close: {prettyCutoff(g.cutoffAt)}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button className="btn btn-small btn-light" type="button" onClick={() => showOrders(g)}>Orders</button>
                        {g.status === 'closed' && <button className="btn btn-small" type="button" onClick={() => changeGroup(g, 'confirm')}>Confirm</button>}
                        {g.status === 'confirmed' && <button className="btn btn-small" type="button" onClick={() => changeGroup(g, 'complete')}>Mark completed</button>}
                        {['open', 'closed', 'confirmed'].includes(g.status) && (
                          <button className="btn btn-small btn-danger" type="button" onClick={() => changeGroup(g, 'cancel')}>Cancel</button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </section>

              {orders && (
                <section className="card" style={{ overflowX: 'auto' }}>
                  <div className="card-head">
                    <h2 className="card-title">Orders: {orders.group.title}</h2>
                    <button className="link-btn" type="button" onClick={() => setOrders(null)}>Close</button>
                  </div>
                  <p className="row-sub" style={{ marginTop: 0 }}>Names are shown to you only so you can hand over the right food. Do not share them.</p>
                  {orders.members.length === 0 ? (
                    <p className="page-sub">Nobody has joined yet.</p>
                  ) : (
                    <table className="table">
                      <thead><tr><th>Student</th><th>Order</th></tr></thead>
                      <tbody>
                        {orders.members.map((m) => (
                          <tr key={m.fullName}>
                            <td>{m.fullName}</td>
                            <td>
                              {m.lines.length === 0
                                ? 'No items chosen yet'
                                : m.lines.map((l) => `${l.quantity} × ${l.itemName}`).join(', ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}