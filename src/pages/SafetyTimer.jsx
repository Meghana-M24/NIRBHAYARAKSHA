import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { checkInTimer, getActiveTimer, startTimer } from '../lib/safetyTimer';
import './SafetyTimer.css';

const DURATION_OPTIONS = [
  { label: '5 min', value: 5 },
  { label: '30 min', value: 30 },
  { label: '1 hour', value: 60 },
  { label: '2 hours', value: 120 },
  { label: '3 hours', value: 180 },
];

function SafetyTimer() {
  const navigate = useNavigate();
  const [active, setActive] = useState(null);
  const [selectedDuration, setSelectedDuration] = useState(5);
  const [message, setMessage] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    getActiveTimer()
      .then((t) => { if (mounted) setActive(t || null); })
      .catch(() => { /* ignore */ })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  async function handleStart() {
    setError(''); setBusy(true);
    try {
      const t = await startTimer({ durationMinutes: selectedDuration, message: message || 'Safety timer started from app.' });
      setActive(t);
    } catch (err) {
      setError(err.message || 'Could not start timer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckIn() {
    if (!active?._id) return;
    if (!/^\d{4}$/.test(pin)) { setError('Enter your 4-digit PIN.'); return; }
    setError(''); setBusy(true);
    try {
      await checkInTimer({ timerId: active._id, pin });
      setActive(null);
      setPin('');
      alert('Checked in successfully. Timer cleared.');
    } catch (err) {
      setError(err.message || 'Check-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="timer-page">
      <nav className="timer-navbar">
        <h2>NIRBHAYARAKSHA</h2>
        <button onClick={() => navigate('/dashboard')}>← Dashboard</button>
      </nav>

      <main className="timer-container">
        <span className="timer-tag">PERSONAL SAFETY</span>
        <h1>Safety Timer</h1>
        <p className="timer-description">Set a server-tracked safety timer. If you do not check in with your PIN before it expires, alerts/records may be triggered by backend logic.</p>

        <div className="timer-card">
          <div className="timer-icon">⏱</div>
          {loading ? (
            <p>Loading…</p>
          ) : active ? (
            <>
              <h2>Active Timer</h2>
              <p>Started: {active.startedAt ? new Date(active.startedAt).toLocaleString() : '—'}</p>
              <p>Expires: {active.expiresAt ? new Date(active.expiresAt).toLocaleString() : '—'}</p>
              <p style={{ marginTop: '0.5rem' }}>{active.message || ''}</p>
              <div style={{ marginTop: '1rem' }}>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength="4"
                  placeholder="4-digit PIN to check in"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  style={{ width: '100%', padding: '0.6rem', textAlign: 'center', letterSpacing: '0.2em' }}
                />
              </div>
              <div className="timer-actions">
                <button className="timer-start" onClick={handleCheckIn} disabled={busy}>{busy ? 'Checking…' : 'Check In Now'}</button>
              </div>
            </>
          ) : (
            <>
              <h2>Start a Timer</h2>
              <div className="timer-options">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    className={selectedDuration === opt.value ? 'selected' : ''}
                    onClick={() => setSelectedDuration(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div style={{ margin: '0.75rem 0' }}>
                <input
                  type="text"
                  placeholder="Optional note (e.g. going to market)"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  style={{ width: '100%', padding: '0.6rem' }}
                />
              </div>
              <div className="timer-actions">
                <button className="timer-start" onClick={handleStart} disabled={busy}>{busy ? 'Starting…' : 'Start Timer'}</button>
              </div>
            </>
          )}
          {error && <p className="timer-note">{error}</p>}
        </div>

        <div className="timer-information">
          <h3>How it works</h3>
          <p>Timers are stored on the server. Use “Check In Now” with your PIN before expiry to clear it. If you used duress PIN behavior is handled server-side (client cannot detect duress).</p>
        </div>
      </main>
    </div>
  );
}

export default SafetyTimer;
