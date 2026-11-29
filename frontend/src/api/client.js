// One shared Axios instance. All API calls start with /api (Vite forwards them to the backend).
import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
  withCredentials: true, // send the login cookie
})

// Turns an API error into a list of readable messages.
export function getErrorMessages(err) {
  const data = err.response && err.response.data
  if (data && Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors.map((e) => e.message)
  }
  if (data && data.message) return [data.message]
  return ['Cannot reach the server. Please try again.']
}

export default api