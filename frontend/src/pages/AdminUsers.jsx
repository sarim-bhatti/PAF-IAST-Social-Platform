import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

const FILTERS = [
  { value: 'pending', label: 'Pending' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: '', label: 'All' },
]

export default function AdminUsers() {
  const { user: me } = useAuth()
  const [filter, setFilter] = useState('pending')
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/admin/users', { params: filter ? { status: filter } : {} })
      setUsers(res.data.users)
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => { load() }, [load])

  async function act(request) {
    setError('')
    try {
      await request()
      await load()
    } catch (err) {
      setError(getErrorMessages(err)[0])
    }
  }

  const verify = (id) => act(() => api.patch(`/admin/users/${id}/verify`))
  const suspend = (id) => act(() => api.patch(`/admin/users/${id}/status`, { action: 'suspend' }))
  const restore = (id) => act(() => api.patch(`/admin/users/${id}/status`, { action: 'restore' }))

  return (
    <>
      <div>
        <h1 className="page-title">Manage users</h1>
        <p className="page-sub">Verify new students, suspend or restore accounts.</p>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {FILTERS.map((f) => (
          <button key={f.label} type="button"
                  className={filter === f.value ? 'btn' : 'btn btn-light'}
                  onClick={() => setFilter(f.value)}>
            {f.label}
          </button>
        ))}
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}

      <section className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <p>Loading...</p>
        ) : users.length === 0 ? (
          <p className="page-sub">No users in this list.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th><th>Email</th><th>Reg. no.</th><th>Role</th><th>Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.fullName}</td>
                  <td>{u.email}</td>
                  <td>{u.registrationNo || '-'}</td>
                  <td>{u.role}</td>
                  <td>
                    <span className={`badge ${u.status === 'active' ? 'green' : u.status === 'pending' ? 'amber' : 'red'}`}>
                      {u.status}
                    </span>
                  </td>
                  <td>
                    {u.id === me.id ? (
                      <span className="row-sub">You</span>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {!u.isVerified && u.status !== 'suspended' && (
                          <button className="btn btn-small" type="button" onClick={() => verify(u.id)}>Verify</button>
                        )}
                        {u.status === 'suspended' ? (
                          <button className="btn btn-small btn-light" type="button" onClick={() => restore(u.id)}>Restore</button>
                        ) : (
                          <button className="btn btn-small btn-danger" type="button" onClick={() => suspend(u.id)}>Suspend</button>
                        )}
                      </div>
                    )}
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