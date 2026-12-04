import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

// Administrators and home food coordinators may see the pages inside.
export default function FoodStaffRoute() {
  const { user } = useAuth()
  if (user.role !== 'admin' && user.role !== 'home_food_coordinator') return <Navigate to="/" replace />
  return <Outlet />
}