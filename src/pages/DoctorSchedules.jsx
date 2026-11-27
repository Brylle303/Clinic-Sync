import { useState } from "react";
import "./DoctorSchedules.css";

function toLocalDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatBlockedDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function DoctorSchedules({ doctors, onUpdateSlots, onToggleBlockDay }) {
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [newSlot, setNewSlot] = useState("09:00 AM");
  const [blockDate, setBlockDate] = useState(() => toLocalDate());

  const activeDocId = selectedDocId ?? doctors[0]?.id ?? "";
  const selectedDoctor = doctors.find(d => String(d.id) === String(activeDocId));
  const blockedDates = selectedDoctor?.blocked_dates || [];
  const isBlockDateBlocked = blockedDates.includes(blockDate);

  const standardTimes = [
    "07:00 AM", "08:00 AM", "09:00 AM", "10:00 AM", "11:00 AM", "12:00 PM",
    "01:00 PM", "02:00 PM", "03:00 PM", "04:00 PM", "05:00 PM", "06:00 PM", "07:00 PM", "08:00 PM"
  ];

  const handleAddSlot = () => {
    if (!selectedDoctor || !newSlot || selectedDoctor.slots?.includes(newSlot)) return;
    
    const updatedSlots = [...(selectedDoctor.slots || []), newSlot];
    updatedSlots.sort((a, b) => new Date('1970/01/01 ' + a) - new Date('1970/01/01 ' + b));
    
    onUpdateSlots(selectedDoctor.id, updatedSlots);
  };

  const handleRemoveSlot = (slotToRemove) => {
    const updatedSlots = (selectedDoctor.slots || []).filter(s => s !== slotToRemove);
    onUpdateSlots(selectedDoctor.id, updatedSlots);
  };

  const handleToggleBlockDate = () => {
    if (!selectedDoctor || !blockDate) return;
    onToggleBlockDay(selectedDoctor.id, blockDate, isBlockDateBlocked);
  };

  return (
    <div className="shift-wrapper">
      <div className="dash-header">
        <h1>Shift Manager</h1>
        <p>Set the standard daily working hours available for patients to book.</p>
      </div>

      <div className="shift-card">
        <div className="shift-doc-selector">
          <label>Select a Doctor to Manage:</label>
          <select value={activeDocId} onChange={e => setSelectedDocId(e.target.value)}>
            {doctors.map(doc => (
              <option key={doc.id} value={doc.id}>{doc.name} ({doc.specialty})</option>
            ))}
          </select>
        </div>

        {selectedDoctor && (
          <>
            <div className="shift-editor">
              <h3>Current Active Slots</h3>
              <div className="slots-container">
                {selectedDoctor.slots?.length === 0 && <p className="empty-text">No slots assigned. Patients cannot book this doctor.</p>}

                {selectedDoctor.slots?.map(slot => (
                  <div key={slot} className="slot-badge-edit">
                    {slot}
                    <button onClick={() => handleRemoveSlot(slot)} className="remove-slot-btn" title="Remove Slot">×</button>
                  </div>
                ))}
              </div>

              <div className="add-slot-row">
                <select value={newSlot} onChange={e => setNewSlot(e.target.value)}>
                  {standardTimes.map(time => <option key={time} value={time}>{time}</option>)}
                </select>
                <button onClick={handleAddSlot} className="save-btn">Add Time Slot</button>
              </div>
            </div>

            <div className="block-date-editor">
              <h3>Blocked Dates</h3>
              <div className="blocked-dates-list">
                {blockedDates.length === 0 && <p className="empty-text">No blocked dates.</p>}

                {[...blockedDates].sort().map(date => (
                  <div key={date} className="blocked-date-chip">
                    <span>{formatBlockedDate(date)}</span>
                    <button
                      type="button"
                      className="remove-slot-btn"
                      title="Unblock Date"
                      onClick={() => onToggleBlockDay(selectedDoctor.id, date, true)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              <div className="block-date-row">
                <input
                  type="date"
                  value={blockDate}
                  onChange={e => setBlockDate(e.target.value)}
                />
                <button
                  type="button"
                  className="save-btn"
                  onClick={handleToggleBlockDate}
                  disabled={!blockDate}
                >
                  {isBlockDateBlocked ? "Unblock Date" : "Block Date"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
