import "./ClinicSync.css";
import logo from "./assets/logo.png";
import { useState, useEffect } from "react";
import { Routes, Route, useNavigate, useLocation, Navigate } from "react-router-dom";
import { TODAY } from "./constants";
import { supabase } from "./supabase";
import { usernameToEmail, USERNAME_PATTERN } from "./auth";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import Dashboard from "./pages/Dashboard";
import BookAppointment from "./pages/BookAppointment";
import PatientRecords from "./pages/PatientRecords";
import DoctorSchedules from "./pages/DoctorSchedules";
import ReschedulePage from "./pages/ReschedulePage";

// Apply one realtime change (INSERT / UPDATE / DELETE) to a list of rows keyed by id.
function applyChange(list, payload) {
  const { eventType, new: next, old } = payload;
  if (eventType === "DELETE") return list.filter(r => r.id !== old.id);
  const i = list.findIndex(r => r.id === next.id);
  if (i === -1) return [...list, next];
  const copy = list.slice();
  copy[i] = next;
  return copy;
}

// Doctor accounts are linked to their doctor record by user_id or username only (no guessing).
function findMyDoctor(doctors, user) {
  if (!user) return null;
  return doctors.find(d =>
    (d.user_id != null && String(d.user_id) === String(user.id)) ||
    (d.username && d.username === user.username)
  ) ?? null;
}

// The signed-in user's profile row. Row Level Security only ever returns the caller's own
// row, so the auth_id filter is belt and braces. The password column is never selected.
async function fetchProfile(authId) {
  const { data } = await supabase
    .from("users")
    .select("id, username, role")
    .eq("auth_id", authId)
    .maybeSingle();
  return data ?? null;
}

function sortByDate(rows) {
  return [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export default function ClinicSync() {
  const navigate = useNavigate();
  const location = useLocation();

  // Auth. The signed-in user comes from a Supabase Auth session, which is kept across
  // page refreshes (D-12). currentUser is the profile row { id, username, role }.
  const [role, setRole] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [authReady, setAuthReady] = useState(false); // false until a saved session has been checked
  const [loginError, setLoginError] = useState("");
  const [registerError, setRegisterError] = useState("");
  const [loading, setLoading] = useState(false);

  // Data
  const [doctors, setDoctors] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [patients, setPatients] = useState([]);
  const [takenSlots, setTakenSlots] = useState([]); // patients only: { doctor_id, date, slot }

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
  // Clean up legacy persisted sessions from previous versions. Older builds saved the whole
  // user row, including the plain-text password (D-02), in the browser; remove it.
  // -------------------------------------------------------
  useEffect(() => {
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k === "clinicsync_role" || k === "clinicsync_user" || k.startsWith("sb-")) {
          localStorage.removeItem(k);
        }
      });
    } catch { /* ignore storage errors */ }
    try {
      sessionStorage.removeItem("clinicsync_role");
      sessionStorage.removeItem("clinicsync_user");
    } catch { /* ignore storage errors */ }
  }, []);

  // -------------------------------------------------------
  // Restore a saved session on load (D-12) and react to sign-out / expired sessions
  // -------------------------------------------------------
  useEffect(() => {
    let active = true;

    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const profile = await fetchProfile(session.user.id);
        if (!active) return;
        if (profile) {
          setRole(profile.role);
          setCurrentUser(profile);
        } else {
          await supabase.auth.signOut(); // signed in, but no ClinicSync profile
        }
      }
      if (active) setAuthReady(true);
    })();

    // Keep this callback synchronous; Supabase advises against awaiting its own calls here.
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setRole(null);
        setCurrentUser(null);
        setDoctors([]); setBookings([]); setPatients([]); setTakenSlots([]);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // -------------------------------------------------------
  // Data fetchers
  // -------------------------------------------------------
  async function fetchDoctors() {
    const { data } = await supabase.from("doctors").select("*");
    if (data) setDoctors(data);
    return data;
  }

  // D-13: each role only asks for the bookings it is allowed to see.
  //   patient -> their own bookings
  //   doctor  -> bookings of their own doctor record
  //   staff   -> all bookings (they manage the whole clinic)
  // Row Level Security (supabase/migrations/003_rls.sql) enforces the same rule on the
  // server; these filters keep the app from even requesting what it must not show.
  async function fetchBookings(doctorId) {
    let query = supabase.from("bookings").select("*").order("date", { ascending: true });
    if (currentUser?.role === "patient") query = query.eq("username", currentUser.username);
    if (currentUser?.role === "doctor") {
      if (doctorId == null) { setBookings([]); return; }
      query = query.eq("doctor_id", doctorId);
    }
    const { data } = await query;
    if (data) setBookings(data);
  }

  // D-13: patients still need to know which slots are taken, but not by whom. The
  // booking_availability view exposes only doctor_id, date and slot.
  async function fetchTakenSlots() {
    const { data } = await supabase.from("booking_availability").select("*");
    if (data) setTakenSlots(data);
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
    const userRole = currentUser.role;
    let myDoctorId = null;

    // D-10: the initial reads are independent, so run them in parallel (one round trip
    // instead of two in sequence). A doctor is the exception: their bookings are looked
    // up by their doctor record, so doctors load first.
    const load = async () => {
      if (userRole === "doctor") {
        const docs = await fetchDoctors();
        myDoctorId = findMyDoctor(docs, currentUser)?.id ?? null;
        await fetchBookings(myDoctorId);
      } else {
        await Promise.all([
          fetchDoctors(),
          fetchBookings(),
          userRole === "staff" ? fetchPatients() : null,
          userRole === "patient" ? fetchTakenSlots() : null,
        ]);
      }
    };
    load();

    // D-13: ignore realtime rows that belong to somebody else.
    const isMine = (row) => {
      if (userRole === "patient") return row.username === currentUser.username;
      if (userRole === "doctor") return myDoctorId != null && String(row.doctor_id) === String(myDoctorId);
      return true;
    };
    const onBookingChange = (payload) => {
      if (payload.eventType !== "DELETE" && !isMine(payload.new)) return;
      setBookings(prev => sortByDate(applyChange(prev, payload)));
      if (userRole === "patient") fetchTakenSlots();
    };

    // Patients cannot receive other patients' booking events (D-13), so their view of
    // taken slots is refreshed on a timer and when the tab becomes visible again. The
    // database unique constraint (D-05) still rejects a booking that races.
    let availabilityTimer = null;
    const onVisible = () => { if (document.visibilityState === "visible") fetchTakenSlots(); };
    if (userRole === "patient") {
      availabilityTimer = setInterval(fetchTakenSlots, 30000);
      document.addEventListener("visibilitychange", onVisible);
    }

    // D-09: realtime push updates so terminals stay fresh.
    // D-10: apply each change from the event payload instead of re-reading the whole
    // table. With N open terminals, a refetch per event meant N full-table reads for
    // every single booking change. A full refetch is only done after a reconnect, to
    // cover events missed while the socket was down.
    const watch = (name, table, onChange, refetch) => {
      let wasSubscribed = false;
      return supabase.channel(name)
        .on("postgres_changes", { event: "*", schema: "public", table }, onChange)
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            if (wasSubscribed) refetch();
            wasSubscribed = true;
          }
        });
    };
    const bookingsChannel = watch("bookings-realtime", "bookings", onBookingChange,
      () => fetchBookings(myDoctorId));
    const doctorsChannel = watch("doctors-realtime", "doctors",
      (payload) => setDoctors(prev => applyChange(prev, payload)), fetchDoctors);
    const patientsChannel = currentUser.role === "staff"
      ? watch("patients-realtime", "patients",
          (payload) => setPatients(prev => applyChange(prev, payload)), fetchPatients)
      : null;

    return () => {
      if (availabilityTimer) clearInterval(availabilityTimer);
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(bookingsChannel);
      supabase.removeChannel(doctorsChannel);
      if (patientsChannel) supabase.removeChannel(patientsChannel);
    };
    // The fetchers are recreated on every render; re-running on each one would reload data in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  // -------------------------------------------------------
  // Auth
  // -------------------------------------------------------
  // D-02: passwords are checked and stored (hashed) by Supabase Auth; the app never
  // reads or writes a password column.
  async function handleLogin(username, password) {
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: usernameToEmail(username),
      password,
    });
    const profile = error || !data?.user ? null : await fetchProfile(data.user.id);
    setLoading(false);

    if (!profile) {
      if (data?.session) await supabase.auth.signOut();
      setLoginError("Invalid credentials.");
      return;
    }

    setRole(profile.role);
    setLoginError("");
    navigate("/dashboard");
    setCurrentUser(profile);
  }

  async function handleRegister(username, password, confirmPassword) {
    if (!username || !password || !confirmPassword) { setRegisterError("Please fill in all fields."); return; }
    if (password !== confirmPassword) { setRegisterError("Passwords do not match."); return; }
    if (!USERNAME_PATTERN.test(username.trim())) {
      setRegisterError("Username must be 3-30 characters: letters, numbers, dots, underscores or hyphens.");
      return;
    }

    // D-04: the role is NOT sent from the browser. The database trigger that creates the
    // profile always makes public registrations patient accounts.
    const cleanName = username.trim();
    const { data, error } = await supabase.auth.signUp({
      email: usernameToEmail(cleanName),
      password,
      options: { data: { username: cleanName } },
    });

    if (error) {
      if (/already (been )?registered/i.test(error.message) || error.code === "user_already_exists") {
        setRegisterError("Username already taken.");
      } else if (error.code === "weak_password" || /password/i.test(error.message)) {
        setRegisterError(error.message);
      } else {
        setRegisterError("Registration failed.");
      }
      return;
    }
    // No session means the project still requires email confirmation (see docs/SECURITY-MIGRATION.md).
    const profile = data.session ? await fetchProfile(data.user.id) : null;
    if (!profile) { setRegisterError("Registration failed."); return; }

    setRole(profile.role);
    setRegisterError("");
    navigate("/dashboard");
    setCurrentUser(profile);
  }

  async function handleLogout() {
    await supabase.auth.signOut(); // the SIGNED_OUT listener above clears role, user and data
    navigate("/");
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
    // D-13: patients do not hold other patients' bookings, so they check the
    // anonymous availability list (cancelled bookings are already left out of it).
    if (role === "patient") {
      return takenSlots.some(t => t.doctor_id === doctorId && t.date === date && normalizeTime(t.slot) === n);
    }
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

    let { data, error } = await supabase
      .from("bookings")
      .insert({ doctor_id: selectedDoctor, date: selectedDate, slot: selectedSlot, patient: patientName, username: currentUser.username, patient_id: matchedPatient?.id ?? null, status: "booked" })
      .select().single();

    // Fallback if new columns (patient_id/status) are not present yet
    if (error && (error.code === "42703" || /column .* does not exist/i.test(error.message || ""))) {
      ({ data, error } = await supabase
        .from("bookings")
        .insert({ doctor_id: selectedDoctor, date: selectedDate, slot: selectedSlot, patient: patientName, username: currentUser.username })
        .select().single());
    }

    if (error) {
      // D-05: unique constraint violation (concurrent booking) or other failure
      if (error.code === "23505") { setBookMsg("That slot is already booked."); await fetchBookings(); return; }
      setBookMsg("Booking failed."); return;
    }
    // Realtime may deliver this same row first, so merge by id rather than append.
    setBookings(prev => sortByDate(applyChange(prev, { eventType: "INSERT", new: data })));
    if (role === "patient") fetchTakenSlots();
    setBookMsg(`✓ Appointment booked for ${patientName}!`);
    setSelectedSlot(null); setPatientName("");
  }

  async function handleCancel(id) {
    // D-08: soft-delete, keep row with status='cancelled' for history
    const { error } = await supabase.from("bookings").update({ status: "cancelled" }).eq("id", id);
    if (error) {
      alert("Cancel failed. Please try again.");
      return;
    }
    // Keep the row in state, only flipping its status
    setBookings(prev => prev.map(b => b.id === id ? { ...b, status: "cancelled" } : b));
    if (role === "patient") fetchTakenSlots();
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

    const isTaken = role === "patient"
      // The availability list has no ids, so leave out the entry for this booking's own slot.
      ? takenSlots.some(
          t => t.doctor_id === doctorId &&
            t.date === targetDate &&
            normalizeTime(t.slot) === normalizeTime(targetSlot) &&
            !(t.date === rescheduleTarget.date && normalizeTime(t.slot) === normalizeTime(rescheduleTarget.slot))
        )
      : bookings.some(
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
      if (error.code === "23505") { setRescheduleError("That slot is already booked or blocked."); await fetchBookings(); return; }
      setRescheduleError("Reschedule failed. Please try again.");
      return;
    }

    setBookings(prev => prev.map(b => b.id === rescheduleTarget.id ? { ...b, date: targetDate, slot: targetSlot } : b));
    if (role === "patient") fetchTakenSlots();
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
      if (data) setBookings(prev => sortByDate(applyChange(prev, { eventType: "INSERT", new: data })));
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
  // Doctor accounts are linked to their doctor record by user_id or username only (no guessing).
  const myDoctor = role === "doctor" ? findMyDoctor(doctors, currentUser) : null;

  let navItems = [];
  if (role === "patient") {
    navItems = [["dashboard", "/dashboard", "Dashboard"], ["book", "/book", "Booking"]];
  } else if (role === "staff") {
    navItems = [["dashboard", "/dashboard", "Dashboard"], ["records", "/records", "Patient Records"]];
  } else if (role === "doctor") {
    // Doctors get the Grid (mapped to /book) and the Shift Manager (mapped to /schedule)
    navItems = [["dashboard", "/dashboard", "Dashboard"], ["book", "/book", "Doctor Schedule"], ["schedule", "/schedule", "Shift Manager"]];
  }

  // Wait for a saved session to be checked, so a refresh on /book does not bounce to the landing page.
  if (!authReady) return null;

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
          <Route path="/dashboard" element={<Dashboard doctors={doctors} bookings={bookings} onReschedule={handleReschedule} onCancel={handleCancel} getDoctorName={getDoctorName} currentUser={currentUser} role={role} myDoctor={myDoctor} />} />
          
          {(role === "patient" || role === "doctor") && (
             <Route path="/book" element={<BookAppointment doctors={doctors} selectedDoctor={selectedDoctor} setSelectedDoctor={setSelectedDoctor} selectedDate={selectedDate} setSelectedDate={setSelectedDate} selectedSlot={selectedSlot} setSelectedSlot={setSelectedSlot} patientName={patientName} setPatientName={setPatientName} bookMsg={bookMsg} setBookMsg={setBookMsg} isSlotBooked={isSlotBooked} isDateBlocked={isDateBlocked} onBook={handleBook} currentUser={currentUser} role={role} bookings={bookings} onCancel={handleCancel} onReschedule={handleReschedule} onToggleBlockSlot={handleToggleBlockSlot} onToggleBlockDay={handleToggleBlockDay} myDoctor={myDoctor} />} />
          )}

          {role === "staff" && (
             <Route path="/records" element={<PatientRecords patients={patients} editPatient={editPatient} setEditPatient={setEditPatient} onSavePatient={handleSavePatient} />} />
          )}

          {role === "doctor" && (
             <Route path="/schedule" element={<DoctorSchedules myDoctor={myDoctor} onUpdateSlots={handleUpdateSlots} onToggleBlockDay={handleToggleBlockDay} />} />
          )}

          <Route path="/reschedule" element={rescheduleTarget ? <ReschedulePage rescheduleTarget={rescheduleTarget} rescheduleSlot={rescheduleSlot} setRescheduleSlot={setRescheduleSlot} isSlotBooked={isSlotBooked} onConfirm={confirmReschedule} onCancel={() => { setRescheduleError(""); navigate("/dashboard"); }} doctors={doctors} rescheduleError={rescheduleError} setRescheduleError={setRescheduleError} /> : <Navigate to="/dashboard" />} />
          <Route path="*" element={<Navigate to="/dashboard" />} />
        </Routes>
      </div>
    </div>
  );
}
