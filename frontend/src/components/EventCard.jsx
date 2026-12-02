// One event shown as a card, with the register / cancel button.
function prettyStart(startsAt) {
  const d = new Date(startsAt)
  return d.toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default function EventCard({ event, canRegister, busy, onRegister, onCancel }) {
  const isCancelledEvent = event.status === 'cancelled'
  const isPast = new Date(event.startsAt) <= new Date()
  const isFull = event.seatsLeft === 0
  const registered = event.myStatus === 'registered'
  const external = Boolean(event.externalUrl)

  let action
  if (registered) {
    action = (
      <button className="btn btn-light" type="button" disabled={busy || isPast} onClick={() => onCancel(event)}>
        {busy ? 'Please wait...' : 'Cancel my registration'}
      </button>
    )
  } else if (isCancelledEvent) {
    action = <button className="btn" type="button" disabled>Event cancelled</button>
  } else if (isPast) {
    action = <button className="btn" type="button" disabled>Event started</button>
  } else if (event.registrationClosed) {
    action = <button className="btn" type="button" disabled>Registration closed</button>
  } else if (external) {
    // Registration happens on another website (for example a Google Form).
    action = (
      <a className="btn" href={event.externalUrl} target="_blank" rel="noopener noreferrer">
        Register on the website
      </a>
    )
  } else if (isFull) {
    action = <button className="btn" type="button" disabled>Event full</button>
  } else {
    action = (
      <button className="btn" type="button" disabled={busy || !canRegister} onClick={() => onRegister(event)}>
        {busy ? 'Please wait...' : 'Register'}
      </button>
    )
  }

  return (
    <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span className="badge blue">{event.societyName}</span>
        {isCancelledEvent && <span className="badge red">Cancelled</span>}
        {registered && <span className="badge green">You are registered</span>}
        {event.myStatus === 'cancelled' && !registered && <span className="badge amber">You cancelled</span>}
      </div>

      <h2 className="card-title">{event.title}</h2>
      <div className="row-sub">{prettyStart(event.startsAt)} · {event.venue}</div>
      {event.description && <p style={{ margin: 0, fontSize: 14 }}>{event.description}</p>}

      {event.eligibility && <div className="row-sub">Who can join: {event.eligibility}</div>}
      {event.registrationDeadline && (
        <div className="row-sub">Register by: {prettyStart(event.registrationDeadline)}</div>
      )}

      {external ? (
        <div className="row-sub">Registration for this event is done on an external website.</div>
      ) : (
        <div className="row-sub">
          {event.capacity === null
            ? `${event.registeredCount} registered (unlimited seats)`
            : `${event.registeredCount} registered · ${event.seatsLeft} seat${event.seatsLeft === 1 ? '' : 's'} left`}
        </div>
      )}

      <div>{action}</div>
    </article>
  )
}