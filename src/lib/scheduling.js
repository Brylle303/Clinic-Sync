export const CLINIC_HOURS = [
  "07:00 AM", "08:00 AM", "09:00 AM", "10:00 AM", "11:00 AM", "12:00 PM",
  "01:00 PM", "02:00 PM", "03:00 PM", "04:00 PM", "05:00 PM", "06:00 PM", "07:00 PM", "08:00 PM"
]

export function normalizeDoctorName(value = "") {
  return value
    .toLowerCase()
    .replace(/^dr\.?\s*/i, "")
    .replace(/[^a-z0-9]/g, "")
}

export function timeToMinutes(time) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(time)
  if (!match) return Number.MAX_SAFE_INTEGER

  let hours = Number(match[1]) % 12
  if (match[3].toUpperCase() === "PM") hours += 12
  return hours * 60 + Number(match[2])
}

export function toLocalDate(date) {
  const d = date instanceof Date ? date : new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function getWeekStart(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay())
}

export function sortSlots(slots) {
  return [...(slots || [])].sort((a, b) => new Date('1970/01/01 ' + a) - new Date('1970/01/01 ' + b))
}
