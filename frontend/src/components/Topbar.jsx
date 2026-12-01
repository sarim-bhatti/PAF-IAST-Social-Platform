import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

function initials(name) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
}

export default function Topbar() {
  const { user, logout } = useAuth()
  const [unread, setUnread] = useState(0)

  const loadCount = useCallback(() => {
    api.get('/notifications/unread-count')
      .then((res) => setUnread(res.data.unreadCount))
      .catch(() => {})
  }, [])

  // Check once, then every minute, and whenever the notifications page changes something.
  useEffect(() => {
    loadCount()
    const timer = setInterval(loadCount, 60000)
    window.addEventListener('notifications-changed', loadCount)
    return () => {
      clearInterval(timer)
      window.removeEventListener('notifications-changed', loadCount)
    }
  }, [loadCount])

  return (
    <header className="topbar">
      <label htmlFor="search" style={{ position: 'absolute', left: '-9999px' }}>Search</label>
      <input id="search" className="search" type="search" placeholder="Search events, rooms, menus" />
      <Link className="link-btn" to="/notifications">
        Notifications
        {unread > 0 && <span className="badge red" style={{ marginLeft: 6 }}>{unread}</span>}
      </Link>
      {user.status === 'suspended' ? (
        <span className="badge red">Suspended</span>
      ) : user.isVerified ? (
        <span className="badge green">Verified student</span>
      ) : (
        <span className="badge amber">Waiting for verification</span>
      )}
      <div className="avatar" title={user.fullName} aria-label="Profile">{initials(user.fullName)}</div>
      <button className="link-btn" type="button" onClick={logout}>Log out</button>
    </header>
  )
}