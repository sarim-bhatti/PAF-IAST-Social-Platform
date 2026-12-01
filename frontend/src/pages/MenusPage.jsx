import { useEffect, useState } from 'react'
import api, { getErrorMessages } from '../api/client.js'
import { DAY_NAMES, MEALS, todayDayNumber, itemIsOnDay } from '../utils/menuDay.js'

function prettyTime(value) {
  if (!value) return 'Not updated yet'
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

function ItemRow({ item }) {
  return (
    <div className="row" style={item.isAvailable ? undefined : { opacity: 0.55 }}>
      <div>
        <div className="row-title">{item.name}</div>
        {!item.isAvailable && <div className="row-sub">Not available right now</div>}
      </div>
      <span className="row-title">{item.price === null ? '' : `Rs. ${item.price}`}</span>
    </div>
  )
}

export default function MenusPage() {
  const [outlets, setOutlets] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [type, setType] = useState('cafeteria')
  const [outletId, setOutletId] = useState(null)
  const [items, setItems] = useState([])
  const [loadingItems, setLoadingItems] = useState(false)
  const [day, setDay] = useState(todayDayNumber())

  useEffect(() => {
    api.get('/menus/outlets')
      .then((res) => {
        setOutlets(res.data.outlets)
        const first = res.data.outlets[0]
        if (first) setType(first.type)
      })
      .catch((err) => setError(getErrorMessages(err)[0]))
      .finally(() => setLoading(false))
  }, [])

  const outletsOfType = outlets.filter((o) => o.type === type)
  const outlet = outletsOfType.find((o) => o.id === outletId) || outletsOfType[0] || null
  const selectedId = outlet ? outlet.id : null

  useEffect(() => {
    if (!selectedId) {
      setItems([])
      return
    }
    setLoadingItems(true)
    api.get(`/menus/outlets/${selectedId}/items`)
      .then((res) => setItems(res.data.items))
      .catch((err) => { setItems([]); setError(getErrorMessages(err)[0]) })
      .finally(() => setLoadingItems(false))
  }, [selectedId])

  const hasCafeteria = outlets.some((o) => o.type === 'cafeteria')
  const hasMess = outlets.some((o) => o.type === 'mess')

  // Cafeteria: group by category.
  const groups = {}
  if (outlet && outlet.type === 'cafeteria') {
    items.forEach((item) => {
      if (!groups[item.category]) groups[item.category] = []
      groups[item.category].push(item)
    })
  }

  return (
    <>
      <div>
        <h1 className="page-title">Menus</h1>
        <p className="page-sub">Cafeteria and hostel mess menus, kept up to date by the staff.</p>
      </div>

      <div className="alert warn" role="note">
        Menu may change. The final decision is with the cafeteria or mess.
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}

      {loading ? (
        <p>Loading...</p>
      ) : outlets.length === 0 ? (
        <section className="card"><p className="page-sub">No menus have been published yet.</p></section>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {hasCafeteria && (
              <button type="button" className={type === 'cafeteria' ? 'btn' : 'btn btn-light'}
                      onClick={() => setType('cafeteria')}>Cafeteria</button>
            )}
            {hasMess && (
              <button type="button" className={type === 'mess' ? 'btn' : 'btn btn-light'}
                      onClick={() => setType('mess')}>Hostel mess</button>
            )}
          </div>

          {outletsOfType.length > 1 && (
            <label className="field" style={{ maxWidth: 320 }}>
              <span>Outlet</span>
              <select value={selectedId || ''} onChange={(e) => setOutletId(Number(e.target.value))}>
                {outletsOfType.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
          )}

          {outlet && (
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <h2 className="card-title">{outlet.name}</h2>
              {outlet.timings && <div className="row-sub">Timings: {outlet.timings}</div>}
              {outlet.contact && <div className="row-sub">Contact: {outlet.contact}</div>}
              <div className="row-sub">Menu last updated: {prettyTime(outlet.menuUpdatedAt)}</div>
              {outlet.deliveryUrl && (
                <div style={{ marginTop: 8 }}>
                  <a className="btn btn-small btn-light" href={outlet.deliveryUrl}
                     target="_blank" rel="noopener noreferrer">
                    Order through the official link
                  </a>
                </div>
              )}
            </section>
          )}

          {outlet && outlet.type === 'mess' && (
            <div>
              <div className="stat-label" style={{ marginBottom: 8 }}>Day</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {DAY_NAMES.map((name, i) => (
                  <button key={name} type="button"
                          className={day === i + 1 ? 'btn btn-small' : 'btn btn-small btn-light'}
                          onClick={() => setDay(i + 1)}>
                    {name.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loadingItems ? (
            <p>Loading menu...</p>
          ) : !outlet ? null : outlet.type === 'mess' ? (
            MEALS.map((meal) => {
              const list = items.filter((i) => i.meal === meal.value && itemIsOnDay(i, day))
              return (
                <section className="card" key={meal.value}>
                  <h2 className="card-title">{meal.label}</h2>
                  {list.length === 0 ? (
                    <p className="page-sub">Nothing listed for {DAY_NAMES[day - 1]}.</p>
                  ) : (
                    list.map((item) => <ItemRow key={item.id} item={item} />)
                  )}
                </section>
              )
            })
          ) : items.length === 0 ? (
            <section className="card"><p className="page-sub">No items on this menu yet.</p></section>
          ) : (
            Object.entries(groups).map(([category, list]) => (
              <section className="card" key={category}>
                <h2 className="card-title">{category}</h2>
                {list.map((item) => <ItemRow key={item.id} item={item} />)}
              </section>
            ))
          )}
        </>
      )}
    </>
  )
}