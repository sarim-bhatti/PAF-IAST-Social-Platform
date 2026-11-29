import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessages } from '../api/client.js'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setErrors(['Please enter your email and password.'])
      return
    }
    setBusy(true)
    setErrors([])
    try {
      await login(email.trim(), password)
      navigate('/')
    } catch (err) {
      setErrors(getErrorMessages(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={handleSubmit} noValidate>
        <div className="brand-logo" style={{ marginBottom: 12 }}>PI</div>
        <h1 className="page-title">Log in</h1>
        <p className="page-sub">PAF-IAST Social Platform</p>

        {errors.length > 0 && (
          <div className="alert error" role="alert">
            {errors.map((m) => <div key={m}>{m}</div>)}
          </div>
        )}

        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>

        <button className="btn" type="submit" disabled={busy}>{busy ? 'Please wait...' : 'Log in'}</button>
        <p className="auth-switch">New student? <Link to="/register">Create an account</Link></p>
        <p className="footer-note">Student-built project. Not an official PAF-IAST service.</p>
      </form>
    </div>
  )
}