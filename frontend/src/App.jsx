import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import AdminRoute from './components/AdminRoute.jsx'
import OrganiserRoute from './components/OrganiserRoute.jsx'
import Dashboard from './pages/Dashboard.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import AdminUsers from './pages/AdminUsers.jsx'
import AdminFacilities from './pages/AdminFacilities.jsx'
import AdminSocieties from './pages/AdminSocieties.jsx'
import ManageEvents from './pages/ManageEvents.jsx'
import SportsBooking from './pages/SportsBooking.jsx'
import LibraryBooking from './pages/LibraryBooking.jsx'
import Events from './pages/Events.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="societies" element={<Events />} />
          <Route path="sports" element={<SportsBooking />} />
          <Route path="library" element={<LibraryBooking />} />
          <Route path="menus" element={<ComingSoon title="Menus" />} />

          <Route element={<OrganiserRoute />}>
            <Route path="manage/events" element={<ManageEvents />} />
          </Route>

          <Route element={<AdminRoute />}>
            <Route path="admin/users" element={<AdminUsers />} />
            <Route path="admin/facilities" element={<AdminFacilities />} />
            <Route path="admin/societies" element={<AdminSocieties />} />
          </Route>

          <Route path="*" element={<ComingSoon title="Page not found" />} />
        </Route>
      </Route>
    </Routes>
  )
}