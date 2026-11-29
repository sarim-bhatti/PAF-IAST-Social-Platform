import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar.jsx'
import Topbar from './Topbar.jsx'

export default function Layout() {
  return (
    <div className="layout">
      <Sidebar />
      <div className="main">
        <Topbar />
        <Outlet />
        <footer className="footer-note">
          Student-built project. Not an official PAF-IAST service. Sample data shown for now.
        </footer>
      </div>
    </div>
  )
}