import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

// Administrators and mess managers may see the pages inside.
export default function MenuManagerRoute() {
  const { user } = useAuth()
  if (user.role !== 'admin' && user.role !== 'mess_manager') return <Navigate to="/" replace />
  return <Outlet />
}