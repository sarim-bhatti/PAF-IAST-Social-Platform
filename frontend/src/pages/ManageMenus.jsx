import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MEALS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
]
const EMPTY_ITEM = { category: '', name: '', price: '', dayOfWeek: '', meal: '' }
const EMPTY_OUTLET = { type: 'cafeteria', name: '', timings: '', contact: '', deliveryUrl: '' }

function prettyTime(value) {
  if (!value) return 'Not yet'
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

// Only https links are allowed (the backend checks this too).
function linkProblem(url) {
  return url && !/^https:\/\/\S+$/i.test(url) ? 'Delivery link must start with https://' : null
}

export default function ManageMenus() {
  const { user } = useAuth()
  const isAdmin = user.role === 'admin'

  const [outlets, setOutlets] = useState([])
  const [outletId, setOutletId] = useState(null)
  const [outletForm, setOutletForm] = useState({ name: '', timings: '', contact: '', deliveryUrl: '' })
  const [items, setItems] = useState([])
  const [itemForm, setItemForm] = useState(EMPTY_ITEM)
  const [editingItemId, setEditingItemId] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [newOutlet, setNewOutlet] = useState(EMPTY_OUTLET)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)

  const outlet = outlets.find((o) => o.id === outletId)
  const isMess = outlet && outlet.type === 'mess'

  const loadOutlets = useCallback(async (selectId) => {
    try {
      const res = await api.get('/menus/outlets', { params: { all: 1 } })
      setOutlets(res.data.outlets)
      setOutletId((current) => selectId ?? current ?? (res.data.outlets[0] ? res.data.outlets[0].id : null))
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadOutlets() }, [loadOutlets])

  // Fill the details form when another outlet is chosen or its saved details change.
  const syncKey = outlet ? [outlet.id, outlet.name, outlet.timings, outlet.contact, outlet.deliveryUrl].join('|') : ''
  useEffect(() => {
    if (!outlet) return
    setOutletForm({
      name: outlet.name,
      timings: outlet.timings || '',
      contact: outlet.contact || '',
      deliveryUrl: outlet.deliveryUrl || '',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey])

  const loadItems = useCallback(async () => {
    if (!outletId) {
      setItems([])
      return
    }
    try {
      const res = await api.get(`/menus/outlets/${outletId}/items`, { params: { all: 1 } })
      setItems(res.data.items)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }, [outletId])

  useEffect(() => {
    setEditingItemId(null)
    setItemForm(EMPTY_ITEM)
    loadItems()
  }, [loadItems])

  function refreshAll() {
    return Promise.all([loadItems(), loadOutlets()])
  }

  function resetMessages() {
    setErrors([])
    setNotice('')
  }

  // ----- outlet -----
  async function saveOutlet(e) {
    e.preventDefault()
    resetMessages()
    const problems = []
    if (isAdmin && outletForm.name.trim().length < 2) problems.push('Name must be at least 2 characters.')
    const bad = linkProblem(outletForm.deliveryUrl.trim())
    if (bad) problems.push(bad)
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    const body = {
      timings: outletForm.timings.trim(),
      contact: outletForm.contact.trim(),
      deliveryUrl: outletForm.deliveryUrl.trim(),
    }
    if (isAdmin) body.name = outletForm.name.trim()
    try {
      await api.patch(`/menus/outlets/${outletId}`, body)
      setNotice('Outlet details saved.')
      await loadOutlets()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function toggleOutlet() {
    resetMessages()
    try {
      await api.patch(`/menus/outlets/${outletId}`, { isActive: !outlet.isActive })
      await loadOutlets()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function addOutlet(e) {
    e.preventDefault()
    resetMessages()
    const problems = []
    if (newOutlet.name.trim().length < 2) problems.push('Name must be at least 2 characters.')
    const bad = linkProblem(newOutlet.deliveryUrl.trim())
    if (bad) problems.push(bad)
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    try {
      const res = await api.post('/menus/outlets', {
        type: newOutlet.type,
        name: newOutlet.name.trim(),
        timings: newOutlet.timings.trim(),
        contact: newOutlet.contact.trim(),
        deliveryUrl: newOutlet.deliveryUrl.trim(),
      })
      setShowAdd(false)
      setNewOutlet(EMPTY_OUTLET)
      setNotice('Outlet added.')
      await loadOutlets(res.data.outlet.id)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  // ----- items -----
  function itemChange(field) {
    return (e) => setItemForm({ ...itemForm, [field]: e.target.value })
  }

  function startEditItem(item) {
    resetMessages()
    setEditingItemId(item.id)
    setItemForm({
      category: item.category,
      name: item.name,
      price: item.price === null ? '' : String(item.price),
      dayOfWeek: item.dayOfWeek === null ? '' : String(item.dayOfWeek),
      meal: item.meal || '',
    })
  }

  function cancelItemEdit() {
    setEditingItemId(null)
    setItemForm(EMPTY_ITEM)
    setErrors([])
  }

  async function saveItem(e) {
    e.preventDefault()
    resetMessages()
    const price = itemForm.price.trim()
    const problems = []
    if (itemForm.category.trim() === '') problems.push('Category is required.')
    if (itemForm.name.trim() === '') problems.push('Item name is required.')
    if (price !== '' && (!Number.isInteger(Number(price)) || Number(price) < 0)) {
      problems.push('Price must be a whole number of rupees (0 or more), or left empty.')
    }
    if (isMess && !itemForm.meal) problems.push('Please choose a meal.')
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    const body = {
      category: itemForm.category.trim(),
      name: itemForm.name.trim(),
      price: price === '' ? null : Number(price),
      dayOfWeek: isMess && itemForm.dayOfWeek !== '' ? Number(itemForm.dayOfWeek) : null,
      meal: isMess ? itemForm.meal : null,
    }
    try {
      if (editingItemId) await api.patch(`/menus/items/${editingItemId}`, body)
      else await api.post(`/menus/outlets/${outletId}/items`, body)
      setNotice(editingItemId ? 'Item updated.' : 'Item added.')
      setEditingItemId(null)
      setItemForm(EMPTY_ITEM)
      await refreshAll()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function toggleAvailable(item) {
    resetMessages()
    try {
      await api.patch(`/menus/items/${item.id}`, { isAvailable: !item.isAvailable })
      await refreshAll()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  return (
    <>
      <div>
        <h1 className="page-title">Manage menus</h1>
        <p className="page-sub">
          Keep the cafeteria and mess menus up to date. Items are never deleted: mark them unavailable instead,
          so the history stays safe. Students see the &quot;last updated&quot; time.
        </p>
      </div>

      {errors.length > 0 && (
        <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
      )}
      {notice && <div className="alert ok" role="status">{notice}</div>}

      <section className="card" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="field" style={{ minWidth: 260 }}>
          <span>Outlet</span>
          <select value={outletId || ''} onChange={(e) => { resetMessages(); setOutletId(Number(e.target.value)) }}>
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.type === 'mess' ? 'Mess' : 'Cafeteria'}){o.isActive ? '' : ' - off'}
              </option>
            ))}
          </select>
        </label>
        {isAdmin && (
          <button className="btn btn-light" type="button" onClick={() => { resetMessages(); setShowAdd(!showAdd) }}>
            {showAdd ? 'Close' : 'Add an outlet'}
          </button>
        )}
      </section>

      {isAdmin && showAdd && (
        <form className="card" onSubmit={addOutlet} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="card-title">Add an outlet</h2>
          <div className="form-grid">
            <label className="field"><span>Type</span>
              <select value={newOutlet.type} onChange={(e) => setNewOutlet({ ...newOutlet, type: e.target.value })}>
                <option value="cafeteria">Cafeteria</option>
                <option value="mess">Hostel mess</option>
              </select>
            </label>
            <label className="field"><span>Name</span>
              <input value={newOutlet.name} onChange={(e) => setNewOutlet({ ...newOutlet, name: e.target.value })} />
            </label>
            <label className="field"><span>Timings (optional)</span>
              <input value={newOutlet.timings} placeholder="8am - 10pm"
                     onChange={(e) => setNewOutlet({ ...newOutlet, timings: e.target.value })} />
            </label>
            <label className="field"><span>Contact (optional)</span>
              <input value={newOutlet.contact} onChange={(e) => setNewOutlet({ ...newOutlet, contact: e.target.value })} />
            </label>
          </div>
          <label className="field"><span>Official delivery link (optional, must start with https://)</span>
            <input value={newOutlet.deliveryUrl} onChange={(e) => setNewOutlet({ ...newOutlet, deliveryUrl: e.target.value })} />
          </label>
          <div><button className="btn" type="submit">Add outlet</button></div>
        </form>
      )}

      {loading ? (
        <p>Loading...</p>
      ) : !outlet ? (
        <section className="card">
          <p className="page-sub">
            There are no outlets yet.{isAdmin ? ' Use "Add an outlet" above.' : ' Ask an administrator to add one.'}
          </p>
        </section>
      ) : (
        <>
          <form className="card" onSubmit={saveOutlet} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-head">
              <h2 className="card-title">Outlet details</h2>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="badge blue">{outlet.type === 'mess' ? 'Mess' : 'Cafeteria'}</span>
                <span className={`badge ${outlet.isActive ? 'green' : 'red'}`}>{outlet.isActive ? 'Visible to students' : 'Hidden'}</span>
              </div>
            </div>
            <p className="row-sub" style={{ margin: 0 }}>Menu last updated: {prettyTime(outlet.menuUpdatedAt)}</p>

            <div className="form-grid">
              {isAdmin && (
                <label className="field"><span>Name</span>
                  <input value={outletForm.name} onChange={(e) => setOutletForm({ ...outletForm, name: e.target.value })} />
                </label>
              )}
              <label className="field"><span>Timings</span>
                <input value={outletForm.timings} placeholder="8am - 10pm"
                       onChange={(e) => setOutletForm({ ...outletForm, timings: e.target.value })} />
              </label>
              <label className="field"><span>Contact</span>
                <input value={outletForm.contact} onChange={(e) => setOutletForm({ ...outletForm, contact: e.target.value })} />
              </label>
            </div>
            <label className="field"><span>Official delivery link (must start with https://)</span>
              <input value={outletForm.deliveryUrl} onChange={(e) => setOutletForm({ ...outletForm, deliveryUrl: e.target.value })} />
            </label>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" type="submit">Save details</button>
              {isAdmin && (
                <button className={`btn ${outlet.isActive ? 'btn-danger' : ''}`} type="button" onClick={toggleOutlet}>
                  {outlet.isActive ? 'Hide from students' : 'Show to students'}
                </button>
              )}
            </div>
          </form>

          <form className="card" onSubmit={saveItem} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 className="card-title">{editingItemId ? 'Edit item' : 'Add a menu item'}</h2>
            <div className="form-grid">
              <label className="field"><span>Category</span>
                <input value={itemForm.category} onChange={itemChange('category')} placeholder={isMess ? 'Main dish' : 'Snacks'} />
              </label>
              <label className="field"><span>Item name</span>
                <input value={itemForm.name} onChange={itemChange('name')} />
              </label>
              <label className="field"><span>Price in rupees (optional)</span>
                <input type="number" min="0" step="1" value={itemForm.price} onChange={itemChange('price')} />
              </label>
              {isMess && (
                <>
                  <label className="field"><span>Meal</span>
                    <select value={itemForm.meal} onChange={itemChange('meal')}>
                      <option value="">Choose...</option>
                      {MEALS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Day</span>
                    <select value={itemForm.dayOfWeek} onChange={itemChange('dayOfWeek')}>
                      <option value="">Every day</option>
                      {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
                    </select>
                  </label>
                </>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" type="submit">{editingItemId ? 'Save changes' : 'Add item'}</button>
              {editingItemId && <button className="btn btn-light" type="button" onClick={cancelItemEdit}>Cancel</button>}
            </div>
          </form>

          <section className="card" style={{ overflowX: 'auto' }}>
            <h2 className="card-title">Menu items</h2>
            {items.length === 0 ? (
              <p className="page-sub">No items yet. Add the first one above.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    {isMess && <><th>Meal</th><th>Day</th></>}
                    <th>Category</th><th>Item</th><th>Price</th><th>Status</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      {isMess && (
                        <>
                          <td>{MEALS.find((m) => m.value === item.meal)?.label || '-'}</td>
                          <td>{item.dayOfWeek ? DAYS[item.dayOfWeek - 1] : 'Every day'}</td>
                        </>
                      )}
                      <td>{item.category}</td>
                      <td>{item.name}</td>
                      <td>{item.price === null ? '-' : `Rs. ${item.price}`}</td>
                      <td>
                        <span className={`badge ${item.isAvailable ? 'green' : 'red'}`}>
                          {item.isAvailable ? 'Available' : 'Not available'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button className="btn btn-small btn-light" type="button" onClick={() => startEditItem(item)}>Edit</button>
                          <button className={`btn btn-small ${item.isAvailable ? 'btn-danger' : ''}`} type="button"
                                  onClick={() => toggleAvailable(item)}>
                            {item.isAvailable ? 'Mark unavailable' : 'Mark available'}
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
      )}
    </>
  )
}