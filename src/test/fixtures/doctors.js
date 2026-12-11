export const doctors = [
  { id: 1, name: "Dr. Ana Reyes", specialty: "General Medicine", slots: ["9:00 AM", "10:00 AM", "2:00 PM", "3:00 PM"], blocked_dates: [], username: "ana" },
  { id: 2, name: "Dr. Marco Santos", specialty: "Pediatrics", slots: ["8:00 AM", "11:00 AM", "1:00 PM", "4:00 PM"], blocked_dates: ["2026-12-02"], username: "marco" },
  { id: 3, name: "Dr. Clara Tan", specialty: "Internal Medicine", slots: [], blocked_dates: [], username: "clara" },
]

export const doctorNullSlots = { id: 4, name: "Dr. Null Slots", specialty: "General", slots: null, blocked_dates: null }
