import BookingPage from '../components/BookingPage.jsx'

export default function LibraryRooms() {
  return (
    <BookingPage
      key="library_room"
      type="library_room"
      title="Library discussion rooms"
      intro="Pick a room and a date, then tap a free slot. Each slot is one hour."
      emptyText="No discussion rooms are available yet."
      notice="Pilot feature: library room booking depends on approval from the library staff."
    />
  )
}