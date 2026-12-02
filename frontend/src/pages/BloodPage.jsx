import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import BloodDirectory from './BloodDirectory.jsx'
import BloodSent from './BloodSent.jsx'
import BloodProfile from './BloodProfile.jsx'
import BloodIncoming from './BloodIncoming.jsx'

const TABS = [
  { id: 'find', label: 'Find a donor' },
  { id: 'sent', label: 'My sent requests' },
  { id: 'incoming', label: 'Requests to me' },
  { id: 'profile', label: 'My donor profile' },
]

export default function BloodPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState('find')
  const canUse = user.isVerified && user.status === 'active'

  return (
    <>
      <div>
        <h1 className="page-title">Blood donors</h1>
        <p className="page-sub">Student volunteers who are willing to help. Joining is optional and donors can leave any time.</p>
      </div>

      <div className="alert warn" role="note">
        Student-built project, not an official PAF-IAST service. In an emergency, contact a hospital or a blood bank.
      </div>

      {!canUse ? (
        <div className="alert warn" role="status">
          Your account must be verified by an administrator before you can use this section.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {TABS.map((t) => (
              <button key={t.id} type="button" className={tab === t.id ? 'btn btn-small' : 'btn btn-small btn-light'}
                      onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'find' && <BloodDirectory onRequestSent={() => setTab('sent')} />}
          {tab === 'sent' && <BloodSent />}
          {tab === 'incoming' && <BloodIncoming />}
          {tab === 'profile' && <BloodProfile />}
        </>
      )}
    </>
  )
}
