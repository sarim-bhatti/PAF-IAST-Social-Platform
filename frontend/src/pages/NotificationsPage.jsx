import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { getErrorMessages } from '../api/client.js'

function prettyTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

// Tells the top bar to refresh its unread count.
function announceChange() {
  window.dispatchEvent(new Event('notifications-changed'))
}

export default function NotificationsPage() {
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await api.get('/notifications')
      setItems(res.data.notifications)
      setUnread(res.data.unreadCount)
    } catch (err) {
      setError(getErrorMessages(err)[0])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function markRead(id) {
    setError('')
    try {
      await api.patch(`/notifications/${id}/read`)
      await load()
      announceChange()
    } catch (err) {
      setError(getErrorMessages(err)[0])
    }
  }

  async function markAll() {
    setError('')
    try {
      await api.patch('/notifications/read-all')
      await load()
      announceChange()
    } catch (err) {
      setError(getErrorMessages(err)[0])
    }
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="page-sub">Updates about your bookings and events. Only you can see these.</p>
        </div>
        {unread > 0 && (
          <button className="btn btn-light" type="button" onClick={markAll}>Mark all as read ({unread})</button>
        )}
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}

      <section className="card">
        {loading ? (
          <p>Loading...</p>
        ) : items.length === 0 ? (
          <p className="page-sub">No notifications yet.</p>
        ) : (
          items.map((n) => (
            <div className="row" key={n.id} style={n.isRead ? undefined : { background: '#E8F1FB', borderRadius: 10, padding: '12px 10px' }}>
              <div>
                <div className="row-title">{n.title}</div>
                <div className="row-sub">{n.message}</div>
                <div className="row-sub">{prettyTime(n.createdAt)}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {n.link && <Link className="link-btn" to={n.link}>Open</Link>}
                {!n.isRead && (
                  <button className="btn btn-small btn-light" type="button" onClick={() => markRead(n.id)}>Mark read</button>
                )}
              </div>
            </div>
          ))
        )}
      </section>
    </>
  )
}