import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const STATUS_BADGE = { open: 'blue', closed: 'amber', confirmed: 'green', completed: 'green', cancelled: 'red' }
const STATUS_TEXT = {
  open: 'Open: people can still join until the cutoff time.',
  closed: 'Closed: waiting for the provider to confirm.',
  confirmed: 'Confirmed by the provider. Collect your food at the pickup point and pay the provider directly.',
  completed: 'Completed.',
  cancelled: 'Cancelled.',
}

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

// Turns { itemId: quantity } into the list the server wants (quantity 0 is left out).
function toOrder(qty) {
  return Object.entries(qty)
    .filter(([, q]) => q > 0)
    .map(([id, q]) => ({ itemId: Number(id), quantity: q }))
}

// Rough total from the prices the provider gave. Money is paid to the provider directly.
function estimate(items, qty) {
  let total = 0
  let unpriced = false
  items.forEach((item) => {
    const q = qty[item.id] || 0
    if (q > 0) {
      if (item.price === null) unpriced = true
      else total += item.price * q
    }
  })
  return { total, unpriced }
}

// The list of items with a quantity box for each one.
function ItemPicker({ items, qty, setQty, disabled }) {
  if (items.length === 0) return <p className="page-sub">This provider has no items available right now.</p>
  return (
    <div>
      {items.map((item) => (
        <div className="row" key={item.id}>
          <div>
            <div className="row-title">{item.name}{item.price === null ? '' : ` · Rs. ${item.price}`}</div>
            {item.description && <div className="row-sub">{item.description}</div>}
          </div>
          <label className="field" style={{ width: 90 }}>
            <span className="stat-label">Quantity</span>
            <input
              type="number" min="0" max="10" disabled={disabled}
              value={qty[item.id] || 0}
              onChange={(e) => {
                const n = Math.max(0, Math.min(10, Math.floor(Number(e.target.value) || 0)))
                setQty({ ...qty, [item.id]: n })
              }}
            />
          </label>
        </div>
      ))}
    </div>
  )
}

function GroupDetail({ groupId, canAct, onChanged, onClose }) {
  const [group, setGroup] = useState(null)
  const [items, setItems] = useState([])
  const [qty, setQty] = useState({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState([])

  const load = useCallback(async () => {
    try {
      const gRes = await api.get(`/home-food/groups/${groupId}`)
      const g = gRes.data.group
      setGroup(g)
      const iRes = await api.get(`/home-food/providers/${g.providerId}/items`)
      setItems(iRes.data.items)
      const q = {}
      g.myOrder.forEach((line) => { q[line.itemId] = line.quantity })
      setQty(q)
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setLoading(false)
    }
  }, [groupId])

  useEffect(() => {
    setLoading(true)
    setErrors([])
    load()
  }, [load])

  async function run(job) {
    setErrors([])
    setBusy(true)
    try {
      await job()
      await load()
      onChanged()
    } catch (err) {
      setErrors(getErrorMessages(err))
      await load()
    } finally {
      setBusy(false)
    }
  }

  function handleJoin() {
    const order = toOrder(qty)
    if (order.length === 0) { setErrors(['Choose at least one item.']); return }
    run(() => api.put(`/home-food/groups/${groupId}/join`, { items: order }))
  }

  function handleLeave() {
    if (!window.confirm('Leave this group order?')) return
    run(() => api.delete(`/home-food/groups/${groupId}/join`))
  }

  function handleStatus(action) {
    if (action === 'cancel' && !window.confirm('Cancel this group order? Everyone in it will be told.')) return
    run(() => api.patch(`/home-food/groups/${groupId}/status`, { action }))
  }

  if (loading) return <section className="card"><p>Loading...</p></section>
  if (!group) {
    return (
      <section className="card">
        {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}
        <button className="btn btn-light" type="button" onClick={onClose}>Back</button>
      </section>
    )
  }

  const joined = group.myStatus === 'joined'
  const full = group.seatsLeft === 0
  const open = group.status === 'open'
  const est = estimate(items, qty)

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 className="card-title">
          {group.providerName} <span className={`badge ${STATUS_BADGE[group.status]}`}>{group.status}</span>
          {joined && <span className="badge green" style={{ marginLeft: 6 }}>You are in</span>}
          {group.isOrganiser && <span className="badge blue" style={{ marginLeft: 6 }}>You started this</span>}
        </h2>
        <button className="link-btn" type="button" onClick={onClose}>Close</button>
      </div>

      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}

      <div className="row-sub">{STATUS_TEXT[group.status]}</div>
      <div className="row-sub">Pickup point: {group.pickupPoint}</div>
      <div className="row-sub">Cutoff: {prettyTime(group.cutoffAt)}</div>
      <div className="row-sub">{group.peopleCount} of {group.maxPeople} people · {group.seatsLeft} place{group.seatsLeft === 1 ? '' : 's'} left</div>

      <div>
        <div className="stat-label">Ordered so far (names are not shown)</div>
        {group.totals.length === 0 ? (
          <div className="row-sub">Nothing yet.</div>
        ) : (
          group.totals.map((t) => <div className="row-sub" key={t.itemId}>{t.quantity} x {t.name}</div>)
        )}
      </div>

      {joined && group.myOrder.length > 0 && (
        <div>
          <div className="stat-label">My order</div>
          {group.myOrder.map((l) => <div className="row-sub" key={l.itemId}>{l.quantity} x {l.name}</div>)}
        </div>
      )}

      {open && (!full || joined) && (
        <div>
          <div className="stat-label" style={{ marginBottom: 6 }}>{joined ? 'Change my order' : 'Choose your items'}</div>
          <ItemPicker items={items} qty={qty} setQty={setQty} disabled={busy || !canAct} />
          {est.total > 0 && (
            <div className="row-sub" style={{ marginTop: 8 }}>
              About Rs. {est.total}{est.unpriced ? ' plus items without a price' : ''}. Prices are for information; you pay the provider directly.
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
            <button className="btn" type="button" disabled={busy || !canAct} onClick={handleJoin}>
              {busy ? 'Please wait...' : joined ? 'Update my order' : 'Join this group'}
            </button>
            {joined && !group.isOrganiser && (
              <button className="btn btn-light" type="button" disabled={busy} onClick={handleLeave}>Leave group</button>
            )}
          </div>
        </div>
      )}

      {open && full && !joined && <div className="alert warn" role="status">This group is full.</div>}

      {group.isOrganiser && (group.status === 'open' || group.status === 'closed') && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {group.status === 'open' && (
            <button className="btn btn-light" type="button" disabled={busy} onClick={() => handleStatus('close')}>Close group now</button>
          )}
          <button className="btn btn-danger" type="button" disabled={busy} onClick={() => handleStatus('cancel')}>Cancel group</button>
        </div>
      )}
    </section>
  )
}

function StartGroup({ canAct, onCreated }) {
  const [providers, setProviders] = useState([])
  const [providerId, setProviderId] = useState('')
  const [items, setItems] = useState([])
  const [qty, setQty] = useState({})
  const [pickupPoint, setPickupPoint] = useState('')
  const [cutoffAt, setCutoffAt] = useState('')
  const [maxPeople, setMaxPeople] = useState('6')
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/home-food/providers')
      .then((res) => setProviders(res.data.providers))
      .catch((err) => setErrors(getErrorMessages(err)))
      .finally(() => setLoading(false))
  }, [])

  function chooseProvider(e) {
    const id = e.target.value
    setProviderId(id)
    setQty({})
    setItems([])
    const p = providers.find((x) => String(x.id) === id)
    if (p) setPickupPoint(p.pickupPoint)
    if (id) {
      api.get(`/home-food/providers/${id}/items`)
        .then((res) => setItems(res.data.items))
        .catch((err) => setErrors(getErrorMessages(err)))
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const problems = []
    const order = toOrder(qty)
    if (!providerId) problems.push('Please choose a provider.')
    if (pickupPoint.trim().length < 2) problems.push('Pickup point is required.')
    if (!cutoffAt) problems.push('Please choose the cutoff time.')
    if (order.length === 0) problems.push('Choose at least one item for yourself.')
    if (problems.length > 0) { setErrors(problems); return }
    setErrors([])
    setBusy(true)
    try {
      const res = await api.post('/home-food/groups', {
        providerId: Number(providerId),
        pickupPoint: pickupPoint.trim(),
        cutoffAt,
        maxPeople: Number(maxPeople),
        items: order,
      })
      onCreated(res.data.group.id)
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setBusy(false)
    }
  }

  const est = estimate(items, qty)

  if (loading) return <p>Loading...</p>
  if (providers.length === 0) {
    return <section className="card"><p className="page-sub">No approved providers yet, so no group can be started. Check back soon.</p></section>
  }

  return (
    <form className="card" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 className="card-title">Start a group order</h2>
      <p className="page-sub">You can have one open group at a time. A group has 2 to 6 people, and the cutoff can be at most 7 days away.</p>
      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}

      <div className="form-grid">
        <label className="field"><span>Provider</span>
          <select value={providerId} onChange={chooseProvider}>
            <option value="">Choose...</option>
            {providers.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
          </select>
        </label>
        <label className="field"><span>Pickup point</span>
          <input value={pickupPoint} onChange={(e) => setPickupPoint(e.target.value)} /></label>
        <label className="field"><span>Order until (cutoff, Pakistan time)</span>
          <input type="datetime-local" value={cutoffAt} onChange={(e) => setCutoffAt(e.target.value)} /></label>
        <label className="field"><span>Most people (2 to 6)</span>
          <select value={maxPeople} onChange={(e) => setMaxPeople(e.target.value)}>
            {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>

      {providerId && (
        <div>
          <div className="stat-label" style={{ marginBottom: 6 }}>Your own items</div>
          <ItemPicker items={items} qty={qty} setQty={setQty} disabled={busy || !canAct} />
          {est.total > 0 && (
            <div className="row-sub" style={{ marginTop: 8 }}>
              About Rs. {est.total}{est.unpriced ? ' plus items without a price' : ''}. You pay the provider directly.
            </div>
          )}
        </div>
      )}

      <div>
        <button className="btn" type="submit" disabled={busy || !canAct}>{busy ? 'Please wait...' : 'Start the group'}</button>
      </div>
    </form>
  )
}

function GroupCard({ group, onOpen }) {
  return (
    <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span className="badge blue">{group.providerName}</span>
        <span className={`badge ${STATUS_BADGE[group.status]}`}>{group.status}</span>
      </div>
      <div className="row-sub">Pickup: {group.pickupPoint}</div>
      <div className="row-sub">Cutoff: {prettyTime(group.cutoffAt)}</div>
      <div className="row-sub">
        {group.peopleCount} of {group.maxPeople} people
        {group.status === 'open' ? ` · ${group.seatsLeft} place${group.seatsLeft === 1 ? '' : 's'} left` : ''}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {group.isOrganiser && <span className="badge blue">You started this</span>}
        {group.myStatus === 'joined' && <span className="badge green">You are in</span>}
        {group.myStatus === 'left' && <span className="badge amber">You left</span>}
      </div>
      <div>
        <button className="btn btn-small" type="button" onClick={() => onOpen(group.id)}>
          {group.myStatus === 'joined' || group.isOrganiser ? 'View' : 'View and join'}
        </button>
      </div>
    </article>
  )
}

const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }

export default function HomeFood() {
  const { user } = useAuth()
  const canAct = user.isVerified && user.status === 'active'

  const [tab, setTab] = useState('open') // 'open' | 'mine' | 'start'
  const [openGroups, setOpenGroups] = useState([])
  const [myGroups, setMyGroups] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState([])

  const loadLists = useCallback(async () => {
    try {
      const [o, m] = await Promise.all([api.get('/home-food/groups'), api.get('/home-food/groups/mine')])
      setOpenGroups(o.data.groups)
      setMyGroups(m.data.groups)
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

  const list = tab === 'open' ? openGroups : myGroups

  return (
    <>
      <div>
        <h1 className="page-title">Home food</h1>
        <p className="page-sub">Order home-cooked food together with a small group. No money goes through this platform.</p>
      </div>

      <div className="alert warn" role="note">
        Student-built, not an official PAF-IAST service. Food is made by individuals; ask about ingredients before ordering.
      </div>

      {!canAct && (
        <div className="alert warn" role="status">
          Your account is waiting for verification by an administrator. You can look around now and join once you are verified.
        </div>
      )}

      {errors.length > 0 && <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className={`btn ${tab === 'open' ? '' : 'btn-light'}`} type="button" onClick={() => { setTab('open'); setSelectedId(null) }}>Open groups</button>
        <button className={`btn ${tab === 'mine' ? '' : 'btn-light'}`} type="button" onClick={() => { setTab('mine'); setSelectedId(null) }}>My groups</button>
        <button className={`btn ${tab === 'start' ? '' : 'btn-light'}`} type="button" onClick={() => { setTab('start'); setSelectedId(null) }}>Start a group</button>
      </div>

      {tab === 'start' ? (
        <StartGroup canAct={canAct} onCreated={handleCreated} />
      ) : (
        <>
          {selectedId && (
            <GroupDetail
              groupId={selectedId}
              canAct={canAct}
              onChanged={loadLists}
              onClose={() => setSelectedId(null)}
            />
          )}
          {loading ? (
            <p>Loading...</p>
          ) : list.length === 0 ? (
            <section className="card">
              <p className="page-sub">
                {tab === 'open' ? 'No open group orders right now. Start one!' : 'You are not part of any group order yet.'}
              </p>
            </section>
          ) : (
            <div style={gridStyle}>
              {list.map((g) => <GroupCard key={g.id} group={g} onOpen={setSelectedId} />)}
            </div>
          )}
        </>
      )}
    </>
  )
}