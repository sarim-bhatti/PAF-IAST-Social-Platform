import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessages } from '../api/client.js'

// Same pattern as the backend (backend/src/modules/auth/auth.validation.js)
const REG_NO = /^[A-Za-z]\d{2}[A-Za-z]\d{4}[A-Za-z]{2,3}\d{3}$/

function checkForm(f) {
  const problems = []
  if (f.fullName.trim().length < 3) problems.push('Full name must be at least 3 characters.')
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) problems.push('Enter a valid email address.')
  if (!REG_NO.test(f.registrationNo.trim())) problems.push('Enter a valid registration number, e.g. B25F0656CS005.')
  if (f.password.length < 8) problems.push('Password must be at least 8 characters.')
  else if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) problems.push('Password needs at least one letter and one number.')
  if (f.password !== f.confirm) problems.push('Passwords do not match.')
  return problems
}

export default function Register() {
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', registrationNo: '', password: '', confirm: '' })
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  function update(field) {
    return (e) => setForm({ ...form, [field]: e.target.value })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const problems = checkForm(form)
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    setBusy(true)
    setErrors([])
    try {
      await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        registrationNo: form.registrationNo.trim(),
        password: form.password,
      })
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
        <h1 className="page-title">Create account</h1>
        <p className="page-sub">An administrator will verify you before you can book.</p>

        {errors.length > 0 && (
          <div className="alert error" role="alert">
            {errors.map((m) => <div key={m}>{m}</div>)}
          </div>
        )}

        <label className="field"><span>Full name</span>
          <input value={form.fullName} onChange={update('fullName')} autoComplete="name" /></label>
        <label className="field"><span>Email</span>
          <input type="email" value={form.email} onChange={update('email')} autoComplete="email" /></label>
        <label className="field"><span>Registration number</span>
          <input value={form.registrationNo} onChange={update('registrationNo')} placeholder="B25F0656CS005" /></label>
        <label className="field"><span>Password</span>
          <input type="password" value={form.password} onChange={update('password')} autoComplete="new-password" /></label>
        <label className="field"><span>Confirm password</span>
          <input type="password" value={form.confirm} onChange={update('confirm')} autoComplete="new-password" /></label>

        <button className="btn" type="submit" disabled={busy}>{busy ? 'Please wait...' : 'Register'}</button>
        <p className="auth-switch">Already registered? <Link to="/login">Log in</Link></p>
        <p className="footer-note">Student-built project. Not an official PAF-IAST service.</p>
      </form>
    </div>
  )
}