import "./ClinicSync.css";
import logo from "./assets/logo.png";
import { useState, useEffect } from "react";
import { Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { TODAY } from "./constants";
import { supabase } from "./supabase";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import Dashboard from "./pages/Dashboard";
import BookAppointment from "./pages/BookAppointment";
import PatientRecords from "./pages/PatientRecords";
import DoctorSchedules from "./pages/DoctorSchedules";
import ReschedulePage from "./pages/ReschedulePage";

export default function ClinicSync() {
  const navigate = useNavigate();
  const location = useLocation();

  // Auth (persisted across refreshes - D-12)
  const [role, setRole] = useState(() => {
    try { return sessionStorage.getItem("clinicsync_role") || null; } catch { return null; }
  });
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const raw = sessionStorage.getItem("clinicsync_user");
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  const [loginError, setLoginError] = useState("");
  const [registerError, setRegisterError] = useState("");
  const [loading, setLoading] = useState(false);

  // Data
  const [doctors, setDoctors] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [patients, setPatients] = useState([]);

  // Booking form
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [selectedDate, setSelectedDate] = useState(TODAY);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [patientName, setPatientName] = useState("");
  const [bookMsg, setBookMsg] = useState("");

  // Reschedule
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleSlot, setRescheduleSlot] = useState(null);
  const [rescheduleError, setRescheduleError] = useState("");

  // Patient editing
  const [editPatient, setEditPatient] = useState(null);

  // -------------------------------------------------------
  // Clean up legacy persisted sessions from previous versions (localStorage)
  // -------------------------------------------------------
  useEffect(() => {
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k === "clinicsync_role" || k === "clinicsync_user" || k.startsWith("sb-")) {
          localStorage.removeItem(k);
        }
      });
    } catch { /* ignore storage errors */ }
  }, []);

  // -------------------------------------------------------
  // Data fetchers
  // -------------------------------------------------------
  async function fetchDoctors() {
    const { data } = await supabase.from("doctors").select("*");
    if (data) setDoctors(data);
    return data;
  }

  async function fetchBookings() {
    const { data } = await supabase.from("bookings").select("*").order("date", { ascending: true });
    if (data) setBookings(data);
  }

  async function fetchPatients() {
    const { data } = await supabase.from("patients").select("*");
    if (data) setPatients(data);
  }

  // -------------------------------------------------------
  // Fetch on login
  // -------------------------------------------------------
  useEffect(() => {
    if (!currentUser) return;
    // Data loading intentionally updates state after async Supabase requests.
    fetchDoctors().then(() => {
      fetchBookings();
    });
    if (currentUser.role === "staff") fetchPatients();

    // D-09: realtime push updates so terminals stay fresh
    const bookingsChannel = supabase.channel("bookings-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        fetchBookings();
      })
      .subscribe();
    const doctorsChannel = supabase.channel("doctors-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "doctors" }, () => {
        fetchDoctors();
      })
      .subscribe();
    const patientsChannel = currentUser.role === "staff" ? supabase.channel("patients-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "patients" }, () => {
        fetchPatients();
      })
      .subscribe() : null;

    return () => {
      supabase.removeChannel(bookingsChannel);
      supabase.removeChannel(doctorsChannel);
      if (patientsChannel) supabase.removeChannel(patientsChannel);
    };
  }, [currentUser]);

  // -------------------------------------------------------
  // Auth
  // -------------------------------------------------------
  async function handleLogin(username, password) {
    setLoading(true);
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("username", username)
      .eq("password", password)
      .single();
      
    setLoading(false);
    
    if (error || !data) { 
      setLoginError("Invalid credentials."); 
      return; 
    }
    
    setRole(data.role);
    setLoginError("");
    try { sessionStorage.setItem("clinicsync_role", data.role); sessionStorage.setItem("clinicsync_user", JSON.stringify(data)); } catch (err) { void err; }
    navigate("/dashboard");
    setCurrentUser(data);
  }

  async function handleRegister(username, password, confirmPassword) {
    // D-04: public registration creates patient accounts only
    const assignedRole = "patient";
    if (!username || !password || !confirmPassword) { setRegisterError("Please fill in all fields."); return; }
    if (password !== confirmPassword) { setRegisterError("Passwords do not match."); return; }
    const { data: existing } = await supabase.from("users").select("id").eq("username", username).single();
    if (existing) { setRegisterError("Username already taken."); return; }
    const { data, error } = await supabase.from("users").insert({ username, password, role: assignedRole }).select().single();
    if (error) { setRegisterError("Registration failed."); return; }
    setRole(data.role);
    setRegisterError("");
    try { sessionStorage.setItem("clinicsync_role", data.role); sessionStorage.setItem("clinicsync_user", JSON.stringify(data)); } catch (err) { void err; }
    navigate("/dashboard");
    setCurrentUser(data);
  }

  function handleLogout() {
    setRole(null);
    setDoctors([]); setBookings([]); setPatients([]);
    try { sessionStorage.removeItem("clinicsync_role"); sessionStorage.removeItem("clinicsync_user"); } catch (err) { void err; }
    navigate("/");
    setCurrentUser(null);
  }

  // -------------------------------------------------------
  // Booking
  // -------------------------------------------------------
  // D-11: normalize time strings so "9:00 AM" and "09:00 AM" are treated as the same slot
  function normalizeTime(t) {
    if (!t) return "";
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(t).trim());
    if (!m) return String(t).trim().toLowerCase();
    let h = Number(m[1]) % 12;
    if (m[3].toUpperCase() === "PM") h += 12;
    return `${String(h).padStart(2, "0")}:${m[2]}`;
  }
  function isSlotBooked(doctorId, date, slot) {
    const n = normalizeTime(slot);
    // Cancelled bookings free the slot, so they are ignored here.
    return bookings.some(b => b.doctor_id === doctorId && b.date === date && normalizeTime(b.slot) === n && b.status !== "cancelled");
  }
  const isSlotBookedNormalized = isSlotBooked;
  function isDateBlocked(doctorId, date) {
    return doctors.find(d => d.id === doctorId)?.blocked_dates?.includes(date) ?? false;
  }

  async function handleBook() {
    if (!selectedDoctor || !selectedSlot || !patientName) { setBookMsg("Please fill in all fields."); return; }
    // D-11: compare times normalized so "9:00 AM" and "09:00 AM" match
    if (isSlotBookedNormalized(selectedDoctor, selectedDate, selectedSlot)) { setBookMsg("That slot is already booked."); return; }
    if (isDateBlocked(selectedDoctor, selectedDate)) { setBookMsg("Doctor is unavailable on that date."); return; }
    // D-06: link booking to patient record by id when possible
    const matchedPatient = patients.find(p => p.name === patientName);

    // If a cancelled booking exists for this slot, reuse it (frees the slot while
    // preserving history when the DB partial unique index is in place).
    const cancelledBooking = bookings.find(b =>
      b.doctor_id === selectedDoctor &&
      b.date === selectedDate &&
      normalizeTime(b.slot) === normalizeTime(selectedSlot) &&
      b.status === "cancelled"
    );

    let data;
    let error;

    if (cancelledBooking) {
      ({ data, error } = await supabase
        .from("bookings")
        .update({ doctor_id: selectedDoctor, date: selectedDate, slot: selectedSlot, patient: patientName, username: currentUser.username, patient_id: matchedPatient?.id ?? null, status: "booked" })
        .eq("id", cancelledBooking.id)
        .eq("status", "cancelled")
        .select().single());
    } else {
      ({ data, error } = await supabase
        .from("bookings")
        .insert({ doctor_id: selectedDoctor, date: selectedDate, slot: selectedSlot, patient: patientName, username: currentUser.username, patient_id: matchedPatient?.id ?? null, status: "booked" })
        .select().single());

      // Fallback if new columns (patient_id/status) are not present yet
      if (error && (error.code === "42703" || /column .* does not exist/i.test(error.message || ""))) {
        ({ data, error } = await supabase
          .from("bookings")
          .insert({ doctor_id: selectedDoctor, date: selectedDate, slot: selectedSlot, patient: patientName, username: currentUser.username })
          .select().single());
      }
    }

    // If insert hit the unique constraint, a cancelled row may exist in the DB
    // (without the partial index). Reuse it instead of failing.
    if (error && error.code === "23505") {
      await fetchBookings();
      const freshCancelled = (bookings || []).find(b =>
        b.doctor_id === selectedDoctor &&
        b.date === selectedDate &&
        normalizeTime(b.slot) === normalizeTime(selectedSlot) &&
        b.status === "cancelled"
      );
      // also check freshly fetched via state update timing: refetch above updates state async; re-query DB directly
      if (!freshCancelled) {
        const { data: dbRows } = await supabase
          .from("bookings")
          .select("*")
          .eq("doctor_id", selectedDoctor)
          .eq("date", selectedDate)
          .eq("slot", selectedSlot);
        const dbCancelled = (dbRows || []).find(b => b.status === "cancelled");
        if (dbCancelled) {
          ({ data, error } = await supabase
            .from("bookings")
            .update({ patient: patientName, username: currentUser.username, patient_id: matchedPatient?.id ?? null, status: "booked" })
            .eq("id", dbCancelled.id)
            .eq("status", "cancelled")
            .select().single());
        }
      } else {
        ({ data, error } = await supabase
          .from("bookings")
          .update({ patient: patientName, username: currentUser.username, patient_id: matchedPatient?.id ?? null, status: "booked" })
          .eq("id", freshCancelled.id)
          .eq("status", "cancelled")
          .select().single());
      }
    }

    if (error) {
      // D-05: unique constraint violation (concurrent booking) or other failure
      if (error.code === "23505") { setBookMsg("That slot is already booked."); await fetchBookings(); return; }
      setBookMsg("Booking failed."); return;
    }
    // Update local state: replace reused cancelled row or append new one
    setBookings(prev => {
      const withoutCancelled = prev.filter(b => !(b.doctor_id === selectedDoctor && b.date === selectedDate && normalizeTime(b.slot) === normalizeTime(selectedSlot) && b.status === "cancelled"));
      return [...withoutCancelled.filter(b => b.id !== data.id), data];
    });
    setBookMsg(`✓ Appointment booked for ${patientName}!`);
    setSelectedSlot(null); setPatientName("");
  }

  async function handleCancel(id) {
    // D-08: soft-delete, keep row with status='cancelled' for history
    const { error } = await supabase.from("bookings").update({ status: "cancelled" }).eq("id", id);
    if (error) {
      // fallback to delete if status column not present
      const { error: delErr } = await supabase.from("bookings").delete().eq("id", id);
      if (delErr) { alert("Cancel failed. Please try again."); return; }
      setBookings(bookings.filter(b => b.id !== id));
      return;
    }
    // Keep the cancelled row in state (status updated) so history is preserved
    // while isSlotBooked ignores cancelled rows, freeing the slot.
    setBookings(bookings.map(b => b.id === id ? { ...b, status: "cancelled" } : b));
  }

  function handleReschedule(booking) {
    setRescheduleTarget(booking);
    setRescheduleSlot(null);
    setRescheduleError("");
    navigate("/reschedule");
  }

  async function confirmReschedule(newDate, newSlot) {
    if (!rescheduleTarget) return;

    const targetDate = newDate || rescheduleTarget.date;
    const targetSlot = newSlot || rescheduleSlot;

    if (!targetSlot) {
      setRescheduleError("Please select a new time slot.");
      return;
    }

    setRescheduleError("");

    const doctorId = rescheduleTarget.doctor_id;
    if (isDateBlocked(doctorId, targetDate)) {
      setRescheduleError("The doctor is unavailable on that date.");
      return;
    }

    const isTaken = bookings.some(
      b => b.id !== rescheduleTarget.id &&
        b.doctor_id === doctorId &&
        b.date === targetDate &&
        normalizeTime(b.slot) === normalizeTime(targetSlot) &&
        b.status !== "cancelled"
    );
    if (isTaken) {
      setRescheduleError("That slot is already booked or blocked.");
      return;
    }

    const { error } = await supabase
      .from("bookings")
      .update({ date: targetDate, slot: targetSlot })
      .eq("id", rescheduleTarget.id);

    if (error) {
      setRescheduleError("Reschedule failed. Please try again.");
      return;
    }

    setBookings(bookings.map(b => b.id === rescheduleTarget.id ? { ...b, date: targetDate, slot: targetSlot } : b));
    setRescheduleTarget(null);
    setRescheduleSlot(null);
    setRescheduleError("");
    navigate("/dashboard");
  }

  function getDoctorName(id) {
    return doctors.find(d => d.id == id)?.name || "Unknown";
  }

  // -------------------------------------------------------
  // Doctor schedules
  // -------------------------------------------------------
  async function handleUpdateSlots(doctorId, newSlots) {
    const { error } = await supabase.from("doctors").update({ slots: newSlots }).eq("id", doctorId);
    if (error) { alert("Saving slots failed. Please try again."); return; }
    setDoctors(doctors.map(d => d.id === doctorId ? { ...d, slots: newSlots } : d));
  }

  // -------------------------------------------------------
  // Patients
  // -------------------------------------------------------
  async function handleSavePatient(p) {
    const { error } = await supabase.from("patients").update({ name: p.name, age: p.age, contact: p.contact, notes: p.notes }).eq("id", p.id);
    if (error) { alert("Saving patient failed. Please try again."); return; }
    setPatients(patients.map(x => x.id === p.id ? p : x));
    setEditPatient(null);
  }

  // --- STAFF SLOT BLOCKING ---
  async function handleToggleBlockSlot(doctorId, date, slot, isCurrentlyBlocked, bookingId) {
    if (isCurrentlyBlocked) {
      const { error } = await supabase.from("bookings").delete().eq("id", bookingId);
      if (error) { alert("Unblocking slot failed. Please try again."); return; }
      setBookings(bookings.filter(b => b.id !== bookingId));
    } else {
      const { data, error } = await supabase
        .from("bookings")
        .insert({ doctor_id: doctorId, date: date, slot: slot, patient: "BLOCKED", username: "system" })
        .select().single();
      if (error) { alert("Blocking slot failed. Please try again."); return; }
      if (data) setBookings([...bookings, data]);
    }
  }

  // --- DAY BLOCKING ---
  async function handleToggleBlockDay(doctorId, date, isCurrentlyBlocked) {
    const doc = doctors.find(d => d.id === doctorId);
    if (!doc) return;
    
    let updatedDates;
    if (isCurrentlyBlocked) {
      // Unblock: Remove the date from the array
      updatedDates = (doc.blocked_dates || []).filter(d => d !== date);
    } else {
      // Block: Add the date to the array
      updatedDates = [...(doc.blocked_dates || []), date].filter((v, i, a) => a.indexOf(v) === i);
    }
    
    const { error } = await supabase.from("doctors").update({ blocked_dates: updatedDates }).eq("id", doctorId);
    if (error) { alert("Updating blocked dates failed. Please try again."); return; }
    setDoctors(doctors.map(d => d.id === doctorId ? { ...d, blocked_dates: updatedDates } : d));
  }

  // -------------------------------------------------------
  // Layout
  // -------------------------------------------------------
  let navItems = [];
  if (role === "patient") {
    navItems = [["dashboard", "/dashboard", "Dashboard"], ["book", "/book", "Booking"]];
  } else if (role === "staff") {
    navItems = [["dashboard", "/dashboard", "Dashboard"], ["records", "/records", "Patient Records"]];
  } else if (role === "doctor") {
    // Doctors get the Grid (mapped to /book) and the Shift Manager (mapped to /schedule)
    navItems = [["dashboard", "/dashboard", "Dashboard"], ["book", "/book", "Doctor Schedule"], ["schedule", "/schedule", "Shift Manager"]];
  }

  if (!role) {
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage onLogin={handleLogin} onRegister={handleRegister} loginError={loginError} registerError={registerError} loading={loading} />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    );
  }

  return (
    <div className="clinicsync-app">
      <header className="top-navbar">
        <div className="nav-left">
          <img src={logo} alt="ClinicSync Logo" className="nav-logo" />
        </div>

        <nav className="nav-center">
          {navItems.map(([, path, label]) => {
            const isActive = location.pathname === path;
            return (
              <div key={path} className="nav-item-container">
                <button 
                  className={`nav-link ${isActive ? "active" : ""}`} 
                  onClick={() => navigate(path)}
                >
                  {label}
                </button>
                {isActive && <span className="active-dot"></span>}
              </div>
            );
          })}
        </nav>

        <div className="nav-right">
          <button className="logout-btn" onClick={handleLogout}>Log out</button>
        </div>
      </header>

      <div className="main-content">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" />} />
          <Route path="/dashboard" element={<Dashboard doctors={doctors} bookings={bookings} onReschedule={handleReschedule} onCancel={handleCancel} getDoctorName={getDoctorName} currentUser={currentUser} role={role} />} />
          
          {(role === "patient" || role === "doctor") && (
             <Route path="/book" element={<BookAppointment doctors={doctors} selectedDoctor={selectedDoctor} setSelectedDoctor={setSelectedDoctor} selectedDate={selectedDate} setSelectedDate={setSelectedDate} selectedSlot={selectedSlot} setSelectedSlot={setSelectedSlot} patientName={patientName} setPatientName={setPatientName} bookMsg={bookMsg} setBookMsg={setBookMsg} isSlotBooked={isSlotBooked} isDateBlocked={isDateBlocked} onBook={handleBook} currentUser={currentUser} role={role} bookings={bookings} onCancel={handleCancel} onReschedule={handleReschedule} onToggleBlockSlot={handleToggleBlockSlot} onToggleBlockDay={handleToggleBlockDay} />} />
          )}

          {role === "staff" && (
             <Route path="/records" element={<PatientRecords patients={patients} editPatient={editPatient} setEditPatient={setEditPatient} onSavePatient={handleSavePatient} />} />
          )}

          {role === "doctor" && (
             <Route path="/schedule" element={<DoctorSchedules doctors={doctors} onUpdateSlots={handleUpdateSlots} onToggleBlockDay={handleToggleBlockDay} />} />
          )}

          <Route path="/reschedule" element={rescheduleTarget ? <ReschedulePage rescheduleTarget={rescheduleTarget} rescheduleSlot={rescheduleSlot} setRescheduleSlot={setRescheduleSlot} isSlotBooked={isSlotBooked} onConfirm={confirmReschedule} onCancel={() => { setRescheduleError(""); navigate("/dashboard"); }} doctors={doctors} rescheduleError={rescheduleError} setRescheduleError={setRescheduleError} /> : <Navigate to="/dashboard" />} />
          <Route path="*" element={<Navigate to="/dashboard" />} />
        </Routes>
      </div>
    </div>
  );
}
