import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  checkInTimer,
  getActiveTimer,
  startTimer,
} from '../lib/safetyTimer';
import './SafetyTimer.css';

function SafetyTimer() {
  const navigate = useNavigate();

  const timerOptions = [
    { label: '5 min', value: 5 },
    { label: '30 min', value: 30 },
    { label: '1 hour', value: 60 },
    { label: '2 hours', value: 120 },
    { label: '3 hours', value: 180 },
  ];

  const [selectedDuration, setSelectedDuration] = useState(5);
  const [timer, setTimer] = useState(null);
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  useEffect(() => {
    let active = true;

    getActiveTimer()
      .then((item) => {
        if (!active) return;
        setTimer(item);
        setSecondsRemaining(item?.secondsRemaining ?? 0);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status !== 404) {
          setError(err.message || 'Unable to load the safety timer.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!timer || timer.status !== 'active' || secondsRemaining <= 0) {
      return undefined;
    }

    const interval = setInterval(() => {
      setSecondsRemaining((value) => Math.max(0, value - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [timer, secondsRemaining]);

  async function handleStart(e) {
    e.preventDefault();
    setError('');

    if (!/^\d{4}$/.test(pin)) {
      setError('Enter your 4-digit PIN to start the timer.');
      return;
    }

    try {
      const started = await startTimer({
        pin,
        durationMinutes: selectedDuration,
        message: message.trim(),
      });
      setTimer(started);
      setSecondsRemaining(started?.secondsRemaining ?? 0);
      setPin('');
      setMessage('');
    } catch (err) {
      setError(err.message || 'Unable to start the safety timer.');
    }
  }

  async function handleCheckIn() {
    setError('');
    try {
      const checkedIn = await checkInTimer();
      setTimer(checkedIn);
      setSecondsRemaining(checkedIn?.secondsRemaining ?? 0);
    } catch (err) {
      setError(err.message || 'Unable to check in.');
      const refreshed = await getActiveTimer().catch(() => null);
      setTimer(refreshed);
      setSecondsRemaining(refreshed?.secondsRemaining ?? 0);
    }
  }

  const formatTime = (value) => String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
  const isActive = timer?.status === 'active' && secondsRemaining > 0;
  const isExpired = timer?.status === 'active' && secondsRemaining <= 0;

  return (
    <div className="timer-page">
      <nav className="timer-navbar">
        <h2>NIRBHAYARAKSHA</h2>
        <button onClick={() => navigate('/dashboard')}>← Dashboard</button>
      </nav>

      <main className="timer-container">
        <span className="timer-tag">PERSONAL SAFETY</span>
        <h1>Safety Timer</h1>
        <p className="timer-description">
          Set a timer for your journey. Start requires your PIN, checked in by the backend.
        </p>

        <div className="timer-card">
          <div className="timer-icon">⏱</div>
          <h2>{formatTime(secondsRemaining)}</h2>
          <p>
            {loading
              ? 'Loading timer…'
              : isActive
              ? 'Your timer is running (server-tracked).'
              : timer
              ? 'Timer ended or checked in. Start a new one when ready.'
              : 'No active timer. Start one below.'}
          </p>

          {error && <p className="timer-note">{error}</p>}

          {!isActive && !loading && (
            <form onSubmit={handleStart}>
              <div className="timer-options">
                {timerOptions.map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    className={selectedDuration === option.value ? 'selected' : ''}
                    onClick={() => setSelectedDuration(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <input
                type="password"
                inputMode="numeric"
                maxLength="4"
                placeholder="Enter 4-digit PIN"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                required
              />

              <input
                type="text"
                maxLength="500"
                placeholder="Optional note for contacts"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />

              <button type="submit" className="timer-start">
                Start Timer
              </button>
            </form>
          )}

          {isActive && (
            <div className="timer-actions">
              <button className="timer-pause" onClick={handleCheckIn}>
                I am safe (check in)
              </button>
            </div>
          )}

          {isExpired && (
            <div className="timer-completed">
              <h3>Time may be up on the server</h3>
              <p>If it expired, alerts can be created automatically. Check in if you are safe.</p>
              <button className="timer-start" onClick={handleCheckIn}>
                Try to check in
              </button>
            </div>
          )}
        </div>

        <div className="timer-information">
          <h3>How it works</h3>
          <p>
            The timer is tracked by the backend. If it expires without a check-in, the server may
            create an emergency event and simulated notifications for your trusted contacts (no real SMS).
          </p>
        </div>
      </main>
    </div>
  );
}

export default SafetyTimer;
