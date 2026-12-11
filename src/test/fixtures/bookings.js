export const bookings = [
  { id: 10, doctor_id: 1, date: "2026-11-30", slot: "9:00 AM", patient: "alice", username: "alice", status: "booked" },
  { id: 11, doctor_id: 1, date: "2026-11-30", slot: "10:00 AM", patient: "BLOCKED", username: "system" },
  { id: 12, doctor_id: 2, date: "2026-12-01", slot: "8:00 AM", patient: "bob", username: "bob", status: "booked" },
]

export const patients = [
  { id: 1, name: "Alice Patient", age: 30, contact: "09171234567", notes: "Hypertension" },
  { id: 2, name: "Bob Patient", age: null, contact: null, notes: null },
]

export const users = [
  { id: 1, username: "alice", password: "pass", role: "patient" },
  { id: 2, username: "marco", password: "pass", role: "doctor" },
  { id: 3, username: "staff1", password: "pass", role: "staff" },
]
