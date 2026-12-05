import { NavLink } from 'react-router-dom'
import Icon from './Icon.jsx'
import { useAuth } from '../context/AuthContext.jsx'

// PLACEHOLDER: set the real Campus Connect link later in frontend/.env as VITE_CAMPUS_CONNECT_URL
const CAMPUS_CONNECT_URL = import.meta.env.VITE_CAMPUS_CONNECT_URL || '#'

const links = [
  { to: '/', label: 'Dashboard', icon: 'home', end: true },
  { to: '/societies', label: 'Societies & Events', icon: 'groups' },
  { to: '/sports', label: 'Sports Booking', icon: 'sports' },
  { to: '/library', label: 'Library Rooms', icon: 'library' },
  { to: '/menus', label: 'Menus', icon: 'menu' },
  { to: '/blood', label: 'Blood Donors', icon: 'groups' },
  { to: '/carpool', label: 'Transport', icon: 'sports' },
]

const navClass = ({ isActive }) => `nav${isActive ? ' active' : ''}`

export default function Sidebar() {
  const { user } = useAuth()
  const isAdmin = user.role === 'admin'
  const isOrganiser = isAdmin || user.role === 'society_rep'
  const isManager = isAdmin || user.role === 'facility_admin'
  const isMenuManager = isAdmin || user.role === 'mess_manager'
  const isFoodStaff = isAdmin || user.role === 'home_food_coordinator'

  return (
    <aside className="side">
      <div className="brand">
        <div className="brand-logo">PI</div>
        <div className="brand-text">PAF-IAST<span>Social Platform</span></div>
      </div>

      {links.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
          <Icon name={item.icon} />
          {item.label}
        </NavLink>
      ))}

      <a className="nav" href={CAMPUS_CONNECT_URL} target="_blank" rel="noopener noreferrer">
        <Icon name="link" />
        Campus Connect
      </a>

      <div className="side-label">HOME FOOD</div>
      <NavLink to="/home-food" className={navClass}>
        <Icon name="menu" />
        Home food
      </NavLink>
      <NavLink to="/home-food/provider" className={navClass}>
        <Icon name="home" />
        My kitchen
      </NavLink>
      {isFoodStaff && (
        <NavLink to="/manage/home-food" className={navClass}>
          <Icon name="groups" />
          Manage home food
        </NavLink>
      )}

      {isOrganiser && (
        <>
          <div className="side-label">ORGANISE</div>
          <NavLink to="/manage/events" className={navClass}>
            <Icon name="groups" />
            Manage events
          </NavLink>
          <NavLink to="/manage/announcements" className={navClass}>
            <Icon name="menu" />
            Manage announcements
          </NavLink>
        </>
      )}

      {isMenuManager && (
        <>
          <div className="side-label">FOOD</div>
          <NavLink to="/manage/menus" className={navClass}>
            <Icon name="menu" />
            Manage menus
          </NavLink>
        </>
      )}

      {isManager && (
        <>
          <div className="side-label">FACILITIES</div>
          <NavLink to="/admin/facilities" className={navClass}>
            <Icon name="sports" />
            Manage facilities
          </NavLink>
          <NavLink to="/admin/bookings" className={navClass}>
            <Icon name="library" />
            Bookings overview
          </NavLink>
          <NavLink to="/admin/blocks" className={navClass}>
            <Icon name="sports" />
            Block hours
          </NavLink>
        </>
      )}

      {isAdmin && (
        <>
          <div className="side-label">ADMIN</div>
          <NavLink to="/admin/users" className={navClass}>
            <Icon name="groups" />
            Manage users
          </NavLink>
          <NavLink to="/admin/societies" className={navClass}>
            <Icon name="groups" />
            Manage societies
          </NavLink>
          <NavLink to="/admin/blood" className={navClass}>
            <Icon name="groups" />
            Blood donors (admin)
          </NavLink>
          <NavLink to="/admin/audit" className={navClass}>
            <Icon name="menu" />
            Audit log
          </NavLink>
          <NavLink to="/admin/settings" className={navClass}>
            <Icon name="home" />
            Settings
          </NavLink>
          <NavLink to="/admin/transport" className={navClass}>
  <Icon name="groups" />
  Manage transport
</NavLink>
        </>
      )}

      <div className="side-label">COMING IN LATER PHASES</div>
      
    </aside>
  )
}