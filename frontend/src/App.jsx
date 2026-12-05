import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import AdminRoute from './components/AdminRoute.jsx'
import ManagerRoute from './components/ManagerRoute.jsx'
import MenuManagerRoute from './components/MenuManagerRoute.jsx'
import OrganiserRoute from './components/OrganiserRoute.jsx'
import FoodStaffRoute from './components/FoodStaffRoute.jsx'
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
import AdminBlood from './pages/AdminBlood.jsx'
import ManageBlocks from './pages/ManageBlocks.jsx'
import ManageEvents from './pages/ManageEvents.jsx'
import ManageAnnouncements from './pages/ManageAnnouncements.jsx'
import ManageMenus from './pages/ManageMenus.jsx'
import MenusPage from './pages/MenusPage.jsx'
import NotificationsPage from './pages/NotificationsPage.jsx'
import SocietiesEvents from './pages/SocietiesEvents.jsx'
import SportsBooking from './pages/SportsBooking.jsx'
import LibraryRooms from './pages/LibraryRooms.jsx'
import BloodPage from './pages/BloodPage.jsx'
import HomeFood from './pages/HomeFood.jsx'
import HomeFoodProvider from './pages/HomeFoodProvider.jsx'
import ManageHomeFood from './pages/ManageHomeFood.jsx'
import Transport from './pages/Transport.jsx'
import ManageTransport from './pages/ManageTransport.jsx'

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
          <Route path="menus" element={<MenusPage />} />
          <Route path="blood" element={<BloodPage />} />
          <Route path="carpool" element={<Transport />} />
          <Route path="home-food" element={<HomeFood />} />
          <Route path="home-food/provider" element={<HomeFoodProvider />} />
          <Route path="notifications" element={<NotificationsPage />} />

          <Route element={<OrganiserRoute />}>
            <Route path="manage/events" element={<ManageEvents />} />
            <Route path="manage/announcements" element={<ManageAnnouncements />} />
          </Route>

          <Route element={<MenuManagerRoute />}>
            <Route path="manage/menus" element={<ManageMenus />} />
          </Route>

          <Route element={<FoodStaffRoute />}>
            <Route path="manage/home-food" element={<ManageHomeFood />} />
          </Route>

          <Route element={<ManagerRoute />}>
            <Route path="admin/facilities" element={<AdminFacilities />} />
            <Route path="admin/bookings" element={<AdminBookings />} />
            <Route path="admin/blocks" element={<ManageBlocks />} />
          </Route>

          <Route element={<AdminRoute />}>
          <Route path="admin/transport" element={<ManageTransport />} />
            <Route path="admin/users" element={<AdminUsers />} />
            <Route path="admin/societies" element={<AdminSocieties />} />
            <Route path="admin/blood" element={<AdminBlood />} />
            <Route path="admin/audit" element={<AdminAudit />} />
            <Route path="admin/settings" element={<AdminSettings />} />
          </Route>

          <Route path="*" element={<ComingSoon title="Page not found" />} />
        </Route>
      </Route>
    </Routes>
  )
}