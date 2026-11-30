export function toLocalDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// Local "today" string (YYYY-MM-DD). Use this instead of the UTC-based
// constants.TODAY to avoid off-by-one date bugs near midnight.
export function todayLocal() {
  return toLocalDate(new Date())
}
