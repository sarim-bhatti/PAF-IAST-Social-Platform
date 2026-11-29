import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

// Only admins may see the pages inside. Everyone else goes to the dashboard.
export default function AdminRoute() {
  const { user } = useAuth()
  if (user.role !== 'admin') return <Navigate to="/" replace />
  return <Outlet />
}