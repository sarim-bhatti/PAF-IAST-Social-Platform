import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

// Only admins and society representatives may see the pages inside.
export default function OrganiserRoute() {
  const { user } = useAuth()
  if (user.role !== 'admin' && user.role !== 'society_rep') return <Navigate to="/" replace />
  return <Outlet />
}