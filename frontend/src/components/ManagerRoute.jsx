import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

// Admins and facility administrators may see the pages inside.
export default function ManagerRoute() {
  const { user } = useAuth()
  if (user.role !== 'admin' && user.role !== 'facility_admin') return <Navigate to="/" replace />
  return <Outlet />
}