import BookingPage from '../components/BookingPage.jsx'

export default function SportsBooking() {
  return (
    <BookingPage
      key="sports"
      type="sports"
      title="Sports booking"
      intro="Pick a facility and a date, then tap a free slot. Each slot is one hour."
      emptyText="No sports facilities are available yet."
    />
  )
}