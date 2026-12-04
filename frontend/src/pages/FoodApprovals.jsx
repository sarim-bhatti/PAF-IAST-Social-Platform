import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const FILTERS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'suspended', label: 'Suspended' },
  { value: '', label: 'All' },
]
const BADGE = { pending: 'amber', approved: 'green', rejected: 'red', suspended: 'red' }

export default function FoodApprovals() {
  const [filter, setFilter] = useState('pending')
  const [providers, setProviders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/food/admin/providers', { params: filter ? { status: filter } : {} })
      setProviders(res.data.providers)
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => { load() }, [load])

  async function review(p, action) {
    if (action === 'suspend' && !window.confirm(`Suspend ${p.displayName}? All their open and confirmed groups will be cancelled.`)) return
    setError('')
    setNotice('')
    try {
      await api.patch(`/food/admin/providers/${p.id}/review`, { action })
      setNotice(`${p.displayName}: ${action} done.`)
      await load()
    } catch (err) {
      setError(getErrorMessages(err)[0])
    }
  }

  return (
    <>
      <div>
        <h1 className="page-title">Home food approvals</h1>
        <p className="page-sub">
          Students who want to cook for group orders apply here. Approve only people you trust. Every decision is
          written in the audit log.
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {notice && <div className="alert ok" role="status">{notice}</div>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {FILTERS.map((f) => (
          <button key={f.label} type="button" className={filter === f.value ? 'btn btn-small' : 'btn btn-small btn-light'}
                  onClick={() => setFilter(f.value)}>
            {f.label}
          </button>
        ))}
      </div>

      <section className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <p>Loading...</p>
        ) : providers.length === 0 ? (
          <p className="page-sub">No providers in this list.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Kitchen</th><th>Student</th><th>Pickup point</th><th>About</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {providers.map((p) => (
                <tr key={p.id}>
                  <td>{p.displayName}</td>
                  <td>{p.fullName}<div className="row-sub">{p.email}</div></td>
                  <td>{p.pickupPoint}</td>
                  <td>{p.description || '-'}</td>
                  <td><span className={`badge ${BADGE[p.status] || 'blue'}`}>{p.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {p.status !== 'approved' && (
                        <button className="btn btn-small" type="button" onClick={() => review(p, 'approve')}>Approve</button>
                      )}
                      {p.status === 'pending' && (
                        <button className="btn btn-small btn-danger" type="button" onClick={() => review(p, 'reject')}>Reject</button>
                      )}
                      {p.status === 'approved' && (
                        <button className="btn btn-small btn-danger" type="button" onClick={() => review(p, 'suspend')}>Suspend</button>
                      )}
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