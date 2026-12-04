import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const EMPTY_APPLICATION = { displayName: '', description: '', pickupPoint: '' }
const EMPTY_ITEM = { name: '', description: '', price: '' }
const STATUS_BADGE = { open: 'blue', closed: 'amber', confirmed: 'green', completed: 'green', cancelled: 'red' }

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function HomeFoodProvider() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [provider, setProvider] = useState(null)
  const [items, setItems] = useState([])
  const [groups, setGroups] = useState([])
  const [errors, setErrors] = useState([])
  const [application, setApplication] = useState(EMPTY_APPLICATION)
  const [itemForm, setItemForm] = useState(EMPTY_ITEM)
  const [editingItemId, setEditingItemId] = useState(null)
  const [openGroupId, setOpenGroupId] = useState(null)
  const [detail, setDetail] = useState(null)

  const load = useCallback(async () => {
    try {
      const [mine, grp] = await Promise.all([
        api.get('/home-food/providers/mine'),
        api.get('/home-food/groups/provider'),
      ])
      setProvider(mine.data.provider)
      setItems(mine.data.items)
      setGroups(grp.data.groups)
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function setApp(field) {
    return (e) => setApplication({ ...application, [field]: e.target.value })
  }
  function setItem(field) {
    return (e) => setItemForm({ ...itemForm, [field]: e.target.value })
  }

  async function handleApply(e) {
    e.preventDefault()
    const problems = []
    if (application.displayName.trim().length < 2) problems.push('Please enter a name for your kitchen.')
    if (application.description.trim().length < 10) problems.push('Please describe what you cook (at least 10 characters).')
    if (application.pickupPoint.trim().length < 2) problems.push('Please enter a pickup point.')
    if (problems.length > 0) { setErrors(problems); return }
    setErrors([])
    try {
      await api.post('/home-food/providers/apply', {
        displayName: application.displayName.trim(),
        description: application.description.trim(),
        pickupPoint: application.pickupPoint.trim(),
      })
      setApplication(EMPTY_APPLICATION)
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  function startEditItem(item) {
    setEditingItemId(item.id)
    setItemForm({ name: item.name, description: item.description || '', price: item.price === null ? '' : String(item.price) })
    setErrors([])
  }

  function cancelEditItem() {
    setEditingItemId(null)
    setItemForm(EMPTY_ITEM)
    setErrors([])
  }

  async function handleSaveItem(e) {
    e.preventDefault()
    const problems = []
    if (itemForm.name.trim().length < 2) problems.push('Item name must be at least 2 characters.')
    if (itemForm.price !== '' && (!Number.isInteger(Number(itemForm.price)) || Number(itemForm.price) < 0)) {
      problems.push('Price must be a whole number (or left empty).')
    }
    if (problems.length > 0) { setErrors(problems); return }
    setErrors([])
    const body = {
      name: itemForm.name.trim(),
      description: itemForm.description.trim() || null,
      price: itemForm.price === '' ? null : Number(itemForm.price),
    }
    try {
      if (editingItemId) await api.patch(`/home-food/items/${editingItemId}`, body)
      else await api.post('/home-food/items', body)
      cancelEditItem()
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function toggleItem(item) {
    setErrors([])
    try {
      await api.patch(`/home-food/items/${item.id}`, { isAvailable: !item.isAvailable })
      await load()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function changeStatus(group, action) {
    if (action === 'cancel' && !window.confirm('Cancel this group order? The members will be told.')) return
    setErrors([])
    try {
      await api.patch(`/home-food/groups/${group.id}/status`, { action })
      await load()
      if (openGroupId === group.id) await showDetail(group, true)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function showDetail(group, keepOpen = false) {
    if (!keepOpen && openGroupId === group.id) {
      setOpenGroupId(null)
      setDetail(null)
      return
    }
    try {
      const res = await api.get(`/home-food/groups/${group.id}`)
      setOpenGroupId(group.id)
      setDetail(res.data.group)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  const canApply = !provider || provider.status === 'rejected'
  const canAddItems = provider && (provider.status === 'approved' || provider.status === 'pending')

  return (
    <>
      <div>
        <h1 className="page-title">Home food kitchen</h1>
        <p className="page-sub">Cook for a group of students. This platform handles no money: payment is between you and the students.</p>
      </div>

      <div className="alert warn" role="note">
        Student-built, not an official PAF-IAST service. Food is made by individuals; ask about ingredients before ordering.
      </div>

      {errors.length > 0 && (
        <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
      )}

      {loading ? (
        <p>Loading...</p>
      ) : (
        <>
          {provider && (
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <h2 className="card-title">{provider.displayName}</h2>
                <span className={`badge ${provider.status === 'approved' ? 'green' : provider.status === 'pending' ? 'amber' : 'red'}`}>
                  {provider.status}
                </span>
              </div>
              <div className="row-sub">{provider.description}</div>
              <div className="row-sub">Pickup point: {provider.pickupPoint}</div>
              {provider.status === 'pending' && (
                <div className="row-sub">Your application is waiting for the home food coordinator. You can prepare your items meanwhile.</div>
              )}
              {provider.status === 'rejected' && (
                <div className="row-sub">Not approved{provider.reviewNote ? `: ${provider.reviewNote}` : '.'} You can apply again below.</div>
              )}
              {provider.status === 'suspended' && (
                <div className="row-sub">Your account is suspended{provider.reviewNote ? `: ${provider.reviewNote}` : '.'} Please contact the coordinator.</div>
              )}
            </section>
          )}

          {canApply && (
            <form className="card" onSubmit={handleApply} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 className="card-title">{provider ? 'Apply again' : 'Apply to become a provider'}</h2>
              {!user.isVerified && (
                <div className="alert warn" role="status">Your account must be verified by an administrator before you can apply.</div>
              )}
              <div className="form-grid">
                <label className="field"><span>Kitchen name</span>
                  <input value={application.displayName} onChange={setApp('displayName')} placeholder="Ayesha's Kitchen" /></label>
                <label className="field"><span>Pickup point</span>
                  <input value={application.pickupPoint} onChange={setApp('pickupPoint')} placeholder="Hostel B gate" /></label>
              </div>
              <label className="field"><span>What do you cook? (mention main ingredients)</span>
                <input value={application.description} onChange={setApp('description')} placeholder="Biryani and karahi. Chicken, rice, spices. No nuts." /></label>
              <div>
                <button className="btn" type="submit" disabled={!user.isVerified}>Send application</button>
              </div>
            </form>
          )}

          {canAddItems && (
            <>
              <form className="card" onSubmit={handleSaveItem} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <h2 className="card-title">{editingItemId ? 'Edit item' : 'Add an item'}</h2>
                <div className="form-grid">
                  <label className="field"><span>Item name</span>
                    <input value={itemForm.name} onChange={setItem('name')} placeholder="Chicken biryani" /></label>
                  <label className="field"><span>Price in Rs. (optional, for information only)</span>
                    <input type="number" min="0" value={itemForm.price} onChange={setItem('price')} /></label>
                </div>
                <label className="field"><span>Ingredients and notes (please list the ingredients)</span>
                  <input value={itemForm.description} onChange={setItem('description')} maxLength={200} placeholder="Rice, chicken, yogurt, spices" /></label>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="btn" type="submit">{editingItemId ? 'Save item' : 'Add item'}</button>
                  {editingItemId && <button className="btn btn-light" type="button" onClick={cancelEditItem}>Cancel</button>}
                </div>
              </form>

              <section className="card">
                <h2 className="card-title">My items</h2>
                {items.length === 0 ? (
                  <p className="page-sub">No items yet.</p>
                ) : (
                  items.map((item) => (
                    <div className="row" key={item.id} style={item.isAvailable ? undefined : { opacity: 0.55 }}>
                      <div>
                        <div className="row-title">{item.name}{item.price === null ? '' : ` · Rs. ${item.price}`}</div>
                        {item.description && <div className="row-sub">{item.description}</div>}
                        {!item.isAvailable && <div className="row-sub">Switched off. Students cannot order it.</div>}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button className="btn btn-small btn-light" type="button" onClick={() => startEditItem(item)}>Edit</button>
                        <button className="btn btn-small btn-light" type="button" onClick={() => toggleItem(item)}>
                          {item.isAvailable ? 'Switch off' : 'Switch on'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </section>
            </>
          )}

          {provider && (
            <section className="card">
              <h2 className="card-title">Group orders for my kitchen</h2>
              {groups.length === 0 ? (
                <p className="page-sub">No group orders yet. They appear here when students start one with your kitchen.</p>
              ) : (
                groups.map((g) => (
                  <div key={g.id} style={{ borderTop: '1px solid #E3E8EF', paddingTop: 12, marginTop: 12 }}>
                    <div className="row" style={{ borderTop: 'none' }}>
                      <div>
                        <div className="row-title">
                          Group #{g.id} <span className={`badge ${STATUS_BADGE[g.status]}`}>{g.status}</span>
                        </div>
                        <div className="row-sub">
                          {g.peopleCount} / {g.maxPeople} people · Pickup: {g.pickupPoint} · Cutoff {prettyTime(g.cutoffAt)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button className="btn btn-small btn-light" type="button" onClick={() => showDetail(g)}>
                          {openGroupId === g.id ? 'Hide' : 'Details'}
                        </button>
                        {g.status === 'closed' && (
                          <button className="btn btn-small" type="button" onClick={() => changeStatus(g, 'confirm')}>Confirm order</button>
                        )}
                        {g.status === 'confirmed' && (
                          <button className="btn btn-small" type="button" onClick={() => changeStatus(g, 'complete')}>Mark completed</button>
                        )}
                        {['open', 'closed', 'confirmed'].includes(g.status) && (
                          <button className="btn btn-small btn-danger" type="button" onClick={() => changeStatus(g, 'cancel')}>Cancel</button>
                        )}
                      </div>
                    </div>
                    {openGroupId === g.id && detail && (
                      <div style={{ background: '#F4F7FB', borderRadius: 10, padding: 12, marginTop: 8 }}>
                        <div className="stat-label">What to cook</div>
                        {detail.totals.length === 0 ? (
                          <div className="row-sub">No items.</div>
                        ) : (
                          detail.totals.map((t) => (
                            <div className="row-sub" key={t.itemId}>{t.quantity} x {t.name}</div>
                          ))
                        )}
                        {detail.pickupNames && (
                          <div className="row-sub" style={{ marginTop: 8 }}>
                            Pickup names (first names only): {detail.pickupNames.join(', ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>
          )}
        </>
      )}
    </>
  )
}