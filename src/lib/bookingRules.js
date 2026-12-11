export function isSlotBooked(bookings, doctorId, date, slot) {
  return (bookings || []).some(b => b.doctor_id === doctorId && b.date === date && b.slot === slot)
}

export function isDateBlocked(doctors, doctorId, date) {
  return doctors?.find(d => d.id === doctorId)?.blocked_dates?.includes(date) ?? false
}

// Returns true if the proposed slot is already taken by another booking.
export function isRescheduleConflict(bookings, targetId, doctorId, date, slot) {
  return (bookings || []).some(
    b => b.id !== targetId && b.doctor_id === doctorId && b.date === date && b.slot === slot
  )
}

export function groupBookingsByDate(bookings) {
  return (bookings || []).reduce((acc, booking) => {
    if (!acc[booking.date]) acc[booking.date] = []
    acc[booking.date].push(booking)
    return acc
  }, {})
}
