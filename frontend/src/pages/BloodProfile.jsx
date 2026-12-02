import { useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

export default function BloodProfile() {
  const [loading, setLoading] = useState(true)
  const [registered, setRegistered] = useState(false)
  const [status, setStatus] = useState(null) // 'active' | 'withdrawn' | 'removed' | null
  const [form, setForm] = useState({ bloodGroup: '', phone: '', isAvailable: true, consent: false })
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')

  function applyProfile(data) {
    setRegistered(Boolean(data.registered))
    setStatus(data.donor ? data.donor.status : null)
    if (data.registered && data.donor) {
      setForm({
        bloodGroup: data.donor.bloodGroup,
        phone: data.donor.phone || '',
        isAvailable: data.donor.isAvailable,
        consent: false, // must be confirmed again on every save
      })
    }
  }

  useEffect(() => {
    api.get('/blood/me')
      .then((res) => applyProfile(res.data))
      .catch((err) => setErrors(getErrorMessages(err)))
      .finally(() => setLoading(false))
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setNotice('')
    const problems = []
    if (!form.bloodGroup) problems.push('Please choose your blood group.')
    if (!/^\+?\d{10,13}$/.test(form.phone.replace(/[\s-]/g, ''))) problems.push('Enter a valid phone number (10 to 13 digits).')
    if (!form.consent) problems.push('You must agree to be contacted through the platform.')
    if (problems.length > 0) {
      setErrors(problems)
      return
    }
    setErrors([])
    try {
      const res = await api.put('/blood/me', {
        bloodGroup: form.bloodGroup,
        phone: form.phone.trim(),
        isAvailable: form.isAvailable,
        consent: true,
      })
      applyProfile(res.data)
      setNotice(registered ? 'Your donor profile was updated.' : 'Thank you. You are now listed as a donor.')
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  async function withdraw() {
    if (!window.confirm('Remove yourself from the donor list? Your phone number will be erased.')) return
    setErrors([])
    setNotice('')
    try {
      await api.delete('/blood/me')
      setRegistered(false)
      setStatus('withdrawn')
      setForm({ bloodGroup: '', phone: '', isAvailable: true, consent: false })
      setNotice('You have been removed from the donor list and your phone number was erased.')
    } catch (err) {
      setErrors(getErrorMessages(err))
    }
  }

  if (loading) return <p>Loading...</p>

  if (status === 'removed') {
    return (
      <section className="card">
        <p className="page-sub">Your donor profile was removed by an administrator. Please contact them if you think this is a mistake.</p>
      </section>
    )
  }

  return (
    <>
      {errors.length > 0 && (
        <div className="alert error" role="alert">{errors.map((m) => <div key={m}>{m}</div>)}</div>
      )}
      {notice && <div className="alert ok" role="status">{notice}</div>}

      <form className="card" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560 }}>
        <h2 className="card-title">{registered ? 'Your donor profile' : 'Become a donor'}</h2>
        <p className="row-sub" style={{ margin: 0 }}>
          Nobody sees your name or phone number in the donor list. Students only see your blood group.
          Your phone number is shown to one student only after you accept that student&apos;s request.
        </p>

        <label className="field"><span>Blood group</span>
          <select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
            <option value="">Choose...</option>
            {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>

        <label className="field"><span>Phone number</span>
          <input value={form.phone} placeholder="0300-1234567" autoComplete="tel"
                 onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </label>

        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 14 }}>
          <input type="checkbox" checked={form.isAvailable}
                 onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })} />
          I am available right now (turn this off to hide yourself without leaving)
        </label>

        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14 }}>
          <input type="checkbox" checked={form.consent} style={{ marginTop: 3 }}
                 onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
          I agree to be contacted through this platform by students who need blood, and I understand I can leave at any time.
        </label>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" type="submit">{registered ? 'Save changes' : 'Register as a donor'}</button>
          {registered && (
            <button className="btn btn-danger" type="button" onClick={withdraw}>Leave the donor list</button>
          )}
        </div>
      </form>
    </>
  )
}