import { useAuth } from '../context/AuthContext.jsx'

function initials(name) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
}

export default function Topbar() {
  const { user, logout } = useAuth()

  return (
    <header className="topbar">
      <label htmlFor="search" style={{ position: 'absolute', left: '-9999px' }}>Search</label>
      <input id="search" className="search" type="search" placeholder="Search events, rooms, menus" />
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