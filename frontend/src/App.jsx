import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import AdminRoute from './components/AdminRoute.jsx'
import ManagerRoute from './components/ManagerRoute.jsx'
import OrganiserRoute from './components/OrganiserRoute.jsx'
import Dashboard from './pages/Dashboard.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import AdminUsers from './pages/AdminUsers.jsx'
import AdminFacilities from './pages/AdminFacilities.jsx'
import AdminSocieties from './pages/AdminSocieties.jsx'
import AdminBookings from './pages/AdminBookings.jsx'
import AdminAudit from './pages/AdminAudit.jsx'
import AdminSettings from './pages/AdminSettings.jsx'
import ManageEvents from './pages/ManageEvents.jsx'
import SocietiesEvents from './pages/SocietiesEvents.jsx'
import SportsBooking from './pages/SportsBooking.jsx'
import LibraryRooms from './pages/LibraryRooms.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="societies" element={<SocietiesEvents />} />
          <Route path="sports" element={<SportsBooking />} />
          <Route path="library" element={<LibraryRooms />} />
          <Route path="menus" element={<ComingSoon title="Menus" />} />

          <Route element={<OrganiserRoute />}>
            <Route path="manage/events" element={<ManageEvents />} />
          </Route>

          <Route element={<ManagerRoute />}>
            <Route path="admin/facilities" element={<AdminFacilities />} />
            <Route path="admin/bookings" element={<AdminBookings />} />
          </Route>

          <Route element={<AdminRoute />}>
            <Route path="admin/users" element={<AdminUsers />} />
            <Route path="admin/societies" element={<AdminSocieties />} />
            <Route path="admin/audit" element={<AdminAudit />} />
            <Route path="admin/settings" element={<AdminSettings />} />
          </Route>

          <Route path="*" element={<ComingSoon title="Page not found" />} />
        </Route>
      </Route>
    </Routes>
  )
}