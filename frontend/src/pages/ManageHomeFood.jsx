import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const PROVIDER_BADGE = { pending: 'amber', approved: 'green', rejected: 'red', suspended: 'red' }
const GROUP_BADGE = { open: 'blue', closed: 'amber', confirmed: 'green', completed: 'green', cancelled: 'red' }

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function ManageHomeFood() {
  const { user } = useAuth()
  const allowed = user.role === 'admin' || user.role === 'home_food_coordinator'

  const [tab, setTab] = useState('providers') // 'providers' | 'groups'
  const [providerFilter, setProviderFilter] = useState('pending')
  const [groupFilter, setGroupFilter] = useState('')
  const [providers, setProviders] = useState([])
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState([])
  const [openGroupId, setOpenGroupId] = useState(null)
  const [detail, setDetail] = useState(null)

  const loadProviders = useCallback(async () => {
    try {
      const res = await api.get('/home-food/providers/manage', { params: providerFilter ? { status: providerFilter } : {} })
      setProviders(res.data.providers)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }, [providerFilter])

  const loadGroups = useCallback(async () => {
    try {
      const res = await api.get('/home-food/groups/manage', { params: groupFilter ? { status: groupFilter } : {} })
      setGroups(res.data.groups)
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }, [groupFilter])

  useEffect(() => {
    if (!allowed) return
    setLoading(true)
    const job = tab === 'providers' ? loadProviders() : loadGroups()
    job.finally(() => setLoading(false))
  }, [allowed, tab, loadProviders, loadGroups])

  if (!allowed) return <Navigate to="/" replace />

  async function review(provider, action) {
    let note = null
    if (action === 'reject' || action === 'suspend') {
      note = window.prompt('Reason (optional, the provider will see it):')
      if (note === null) return // pressed Cancel
    }
    setErrors([])
    try {
      await api.patch(`/home-food/providers/${provider.id}/review`, { action, note: note ? note.trim() : null })
      await loadProviders()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function cancelGroup(group) {
    if (!window.confirm(`Cancel group #${group.id}? Everyone in it will be told.`)) return
    setErrors([])
    try {
      await api.patch(`/home-food/groups/${group.id}/status`, { action: 'cancel' })
      setOpenGroupId(null)
      setDetail(null)
      await loadGroups()
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function showDetail(group) {
    if (openGroupId === group.id) {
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

  return (
    <>
      <div>
        <h1 className="page-title">Manage home food</h1>
        <p className="page-sub">Approve providers and keep an eye on group orders. You can see names here; students cannot.</p>
      </div>

      {errors.length > 0 && (
        <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className={`btn ${tab === 'providers' ? '' : 'btn-light'}`} type="button" onClick={() => setTab('providers')}>Providers</button>
        <button className={`btn ${tab === 'groups' ? '' : 'btn-light'}`} type="button" onClick={() => setTab('groups')}>Group orders</button>

        {tab === 'providers' ? (
          <label className="field" style={{ minWidth: 200, marginLeft: 'auto' }}>
            <span>Show</span>
            <select value={providerFilter} onChange={(e) => setProviderFilter(e.target.value)}>
              <option value="">All</option>
              <option value="pending">Waiting for review</option>
              <option value="approved">Approved</option>
              <option value="suspended">Suspended</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
        ) : (
          <label className="field" style={{ minWidth: 200, marginLeft: 'auto' }}>
            <span>Show</span>
            <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
              <option value="">All</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
        )}
      </div>

      <section className="card">
        {loading ? (
          <p>Loading...</p>
        ) : tab === 'providers' ? (
          providers.length === 0 ? (
            <p className="page-sub">No providers here.</p>
          ) : (
            providers.map((p) => (
              <div className="row" key={p.id}>
                <div>
                  <div className="row-title">
                    {p.displayName} <span className={`badge ${PROVIDER_BADGE[p.status]}`}>{p.status}</span>
                  </div>
                  <div className="row-sub">{p.applicant.fullName} · {p.applicant.email}{p.applicant.registrationNo ? ` · ${p.applicant.registrationNo}` : ''}</div>
                  <div className="row-sub">{p.description}</div>
                  <div className="row-sub">Pickup point: {p.pickupPoint}</div>
                  {p.reviewNote && <div className="row-sub">Note: {p.reviewNote}</div>}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {p.status === 'pending' && (
                    <>
                      <button className="btn btn-small" type="button" onClick={() => review(p, 'approve')}>Approve</button>
                      <button className="btn btn-small btn-danger" type="button" onClick={() => review(p, 'reject')}>Reject</button>
                    </>
                  )}
                  {p.status === 'approved' && (
                    <button className="btn btn-small btn-danger" type="button" onClick={() => review(p, 'suspend')}>Suspend</button>
                  )}
                  {p.status === 'suspended' && (
                    <button className="btn btn-small" type="button" onClick={() => review(p, 'reinstate')}>Restore</button>
                  )}
                </div>
              </div>
            ))
          )
        ) : groups.length === 0 ? (
          <p className="page-sub">No group orders here.</p>
        ) : (
          groups.map((g) => (
            <div key={g.id} style={{ borderTop: '1px solid #E3E8EF', paddingTop: 12, marginTop: 12 }}>
              <div className="row" style={{ borderTop: 'none' }}>
                <div>
                  <div className="row-title">
                    Group #{g.id} · {g.providerName} <span className={`badge ${GROUP_BADGE[g.status]}`}>{g.status}</span>
                  </div>
                  <div className="row-sub">
                    {g.peopleCount} / {g.maxPeople} people · Pickup: {g.pickupPoint} · Cutoff {prettyTime(g.cutoffAt)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-small btn-light" type="button" onClick={() => showDetail(g)}>
                    {openGroupId === g.id ? 'Hide' : 'Details'}
                  </button>
                  {['open', 'closed', 'confirmed'].includes(g.status) && (
                    <button className="btn btn-small btn-danger" type="button" onClick={() => cancelGroup(g)}>Cancel group</button>
                  )}
                </div>
              </div>
              {openGroupId === g.id && detail && (
                <div style={{ background: '#F4F7FB', borderRadius: 10, padding: 12, marginTop: 8 }}>
                  <div className="stat-label">People and their orders</div>
                  {(detail.people || []).length === 0 ? (
                    <div className="row-sub">Nobody in this group.</div>
                  ) : (
                    detail.people.map((person, i) => (
                      <div className="row-sub" key={`${person.fullName}-${i}`}>
                        {person.fullName}: {person.items.length === 0 ? 'no items' : person.items.map((it) => `${it.quantity} x ${it.name}`).join(', ')}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </section>
    </>
  )
}