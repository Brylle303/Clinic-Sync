import { useState } from "react";
import './LoginPage.css';
import logo from '../assets/logo.png'; 

export default function LoginPage({ onLogin, onRegister, loginError, registerError, loading }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState("patient"); 
  
  function handleSubmit(e) {
    e.preventDefault();
    
    if (mode === "login") {
      onLogin(username, password);
    } else if (mode === "register") {
      onRegister(username, password, confirmPassword, role);
    }
  }

  function switchMode(newMode) {
    setMode(newMode);
    setUsername(""); setPassword(""); setConfirmPassword("");
  }

  const error = mode === "login" ? loginError : registerError;

  return (
    <div className="auth-container">
      <div className="blob blob-1"></div>
      <div className="blob blob-2"></div>
      <div className="blob blob-3"></div>

      <div className="auth-content">
        <div className="auth-header">
          <img src={logo} alt="ClinicSync Logo" className="auth-logo" />
          <h1>
            {mode === "login" && "Good to see you again"}
            {mode === "register" && "We're glad to have you"}
          </h1>
        </div>

        <form className="auth-card" onSubmit={handleSubmit}>
          
          <div className="input-group">
            <label htmlFor="username">Your email or username</label>
            <input id="username" type="text" value={username} onChange={e => setUsername(e.target.value)} required />
          </div>
          <div className="input-group">
            <label htmlFor="password">Your password</label>
            <input id="password" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
          </div>

          {mode === "register" && (
            <>
              <div className="input-group">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <input id="confirmPassword" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
              </div>
              <div className="input-group">
                <label htmlFor="role">Account Type</label>
                <select id="role" value={role} onChange={e => setRole(e.target.value)} className="role-select">
                  <option value="patient">Patient</option>
                  <option value="staff">Staff</option>
                  <option value="doctor">Doctor</option>
                </select>
              </div>
            </>
          )}

          {error && <div className="error-msg">{error}</div>}

          <button type="submit" className="auth-button" disabled={loading}>
            {loading ? "Signing in..." : (mode === "login" ? "Sign in" : "Register")}
          </button>

          <div className="auth-links">
            {mode === "login" ? (
              <span onClick={() => switchMode("register")}>Don't have an account?</span>
            ) : (
              <span onClick={() => switchMode("login")}>Already have an account?</span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
