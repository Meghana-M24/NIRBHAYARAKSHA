import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { checkInTimer, getLatestTimer, startTimer } from '../lib/safetyTimer';
import './SafetyTimer.css';

const DURATION_OPTIONS = [
  { label: '5 min', value: 5 },
  { label: '30 min', value: 30 },
  { label: '1 hour', value: 60 },
  { label: '2 hours', value: 120 },
  { label: '3 hours', value: 180 },
];

const EXPIRY_POLL_MS = 5000;

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

function formatRemaining(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function notificationOutcomeText(timer) {
  if (!timer) return 'Notification outcome unavailable. No real messages were sent.';

  if (timer.notificationStatus === 'simulated') {
    const count = timer.notificationCount ?? 0;
    return `Simulated notification records created for ${count} contact${count === 1 ? '' : 's'}. No real messages were sent.`;
  }

  if (timer.notificationStatus === 'failed') {
    return 'Notification record creation failed. No real messages were sent.';
  }

  if (timer.notificationStatus === 'not_applicable') {
    return 'No simulated notification records were needed (no contacts). No real messages were sent.';
  }

  if (
    timer.notificationStatus === 'unknown' ||
    timer.notificationStatus == null
  ) {
    return 'Notification record outcome unavailable for this timer. This system only creates simulated notification records; no real messages were sent.';
  }

  return 'Notification record outcome unavailable. No real messages were sent.';
}

function SafetyTimer() {
  const navigate = useNavigate();
  const [active, setActive] = useState(null);
  const [latestEvent, setLatestEvent] = useState(null);
  const [selectedDuration, setSelectedDuration] = useState(5);
  const [message, setMessage] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let mounted = true;

    async function loadLatest() {
      try {
        const result = await getLatestTimer();
        if (!mounted) return;
        setActive(result?.timer || null);
        setLatestEvent(result?.emergencyEvent || null);
      } catch {
        if (mounted) {
          setActive(null);
          setLatestEvent(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadLatest();
    return () => {
      mounted = false;
    };
  }, []);

  const expiresAtMs = active?.expiresAt ? new Date(active.expiresAt).getTime() : NaN;
  const hasValidExpiry = Number.isFinite(expiresAtMs);
  const secondsLeft = hasValidExpiry
    ? Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000))
    : 0;
  const isAwaitingExpiry =
    active?.status === 'active' && hasValidExpiry && expiresAtMs <= nowMs;

  useEffect(() => {
    if (active?.status !== 'active' || !hasValidExpiry) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [active?.status, active?.expiresAt, hasValidExpiry]);

  useEffect(() => {
    if (!isAwaitingExpiry) {
      return undefined;
    }

    let cancelled = false;
    let timeoutId;

    async function pollLatest() {
      try {
        const result = await getLatestTimer();
        if (cancelled) return;

        const timer = result?.timer || null;
        const event = result?.emergencyEvent || null;
        setActive(timer);
        setLatestEvent(event);

        if (!timer || timer.status === 'expired' || timer.status === 'checked_in') {
          return;
        }
      } catch {
        if (cancelled) return;
        // Transient fetch error: retry on the next interval.
      }

      if (!cancelled) {
        timeoutId = window.setTimeout(pollLatest, EXPIRY_POLL_MS);
      }
    }

    pollLatest();

    return () => {
      cancelled = true;
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [isAwaitingExpiry]);

  async function handleStart() {
    setError('');
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter your 4-digit PIN to start the timer.');
      return;
    }
    setBusy(true);
    try {
      const t = await startTimer({
        pin,
        durationMinutes: selectedDuration,
        message: message || 'Safety timer started from app.',
      });
      setActive(t);
      setLatestEvent(null);
      setPin('');
      setMessage('');
      setNowMs(Date.now());
    } catch (err) {
      setError(err.message || 'Could not start timer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckIn() {
    if (!active?.id && !active?._id) return;
    setError('');
    setBusy(true);
    try {
      await checkInTimer();
      setActive(null);
      setLatestEvent(null);
      alert('Checked in successfully. Timer cleared.');
    } catch (err) {
      const msg = err?.message || 'Check-in failed.';
      setError(msg);

      // If the timer expired on the server, refresh to show the backend outcome.
      if (err?.status === 409 || /expired/i.test(msg)) {
        try {
          const result = await getLatestTimer();
          setActive(result?.timer || null);
          setLatestEvent(result?.emergencyEvent || null);
        } catch {
          // Keep the original check-in error visible.
        }
      }
    } finally {
      setBusy(false);
    }
  }

  const showExpired =
    !loading && active?.status === 'expired';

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
          Start a server-tracked timer with your PIN. Check in before expiry to
          clear it (no PIN required to check in).
        </p>

        <div className="timer-card">
          <div className="timer-icon">⏱</div>
          {loading ? (
            <p>Loading…</p>
          ) : active?.status === 'active' ? (
            <>
              <h2>{isAwaitingExpiry ? 'Timer Expired' : 'Active Timer'}</h2>
              <p>Started: {formatDateTime(active.startedAt)}</p>
              <p>Expires: {formatDateTime(active.expiresAt)}</p>
              {!isAwaitingExpiry && (
                <p style={{ marginTop: '0.5rem' }}>
                  <strong>Time remaining:</strong> {formatRemaining(secondsLeft)}
                </p>
              )}
              <p style={{ marginTop: '0.5rem' }}>{active.message || ''}</p>
              {isAwaitingExpiry ? (
                <p className="timer-note" style={{ marginTop: '0.75rem' }}>
                  Timer expired — checking escalation status...
                </p>
              ) : (
                <div className="timer-actions">
                  <button
                    className="timer-start"
                    onClick={handleCheckIn}
                    disabled={busy}
                  >
                    {busy ? 'Checking…' : 'Check In Now'}
                  </button>
                </div>
              )}
            </>
          ) : showExpired ? (
            <>
              <h2>Timer Expired</h2>
              <p>Started: {formatDateTime(active.startedAt)}</p>
              <p>Expired: {formatDateTime(active.expiredAt || active.expiresAt)}</p>
              <p style={{ marginTop: '0.5rem' }}>{active.message || ''}</p>
              <p style={{ marginTop: '0.75rem' }}>
                <strong>Emergency event:</strong>{' '}
                {active.sosEventId || latestEvent?.id
                  ? 'Recorded.'
                  : 'Not recorded.'}
              </p>
              {latestEvent?.triggeredAt && (
                <p>Event recorded at: {formatDateTime(latestEvent.triggeredAt)}</p>
              )}
              <p style={{ marginTop: '0.5rem' }}>
                <strong>Notifications:</strong> {notificationOutcomeText(active)}
              </p>
              <p className="timer-note" style={{ marginTop: '0.75rem' }}>
                Notifications are simulated records only. No real SMS, WhatsApp,
                email, or phone-call messages were sent.
              </p>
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
                    type="button"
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
              <div style={{ margin: '0.75rem 0' }}>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength="4"
                  placeholder="4-digit PIN (required)"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  style={{ width: '100%', padding: '0.6rem', textAlign: 'center', letterSpacing: '0.2em' }}
                />
              </div>
              <div className="timer-actions">
                <button className="timer-start" onClick={handleStart} disabled={busy}>
                  {busy ? 'Starting…' : 'Start Timer'}
                </button>
              </div>
            </>
          )}
          {error && <p className="timer-note">{error}</p>}
        </div>

        {showExpired && (
          <div className="timer-card" style={{ marginTop: '1rem' }}>
            <h2>Start a New Timer</h2>
            <div className="timer-options">
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  className={selectedDuration === opt.value ? 'selected' : ''}
                  onClick={() => setSelectedDuration(opt.value)}
                  type="button"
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
            <div style={{ margin: '0.75rem 0' }}>
              <input
                type="password"
                inputMode="numeric"
                maxLength="4"
                placeholder="4-digit PIN (required)"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                style={{ width: '100%', padding: '0.6rem', textAlign: 'center', letterSpacing: '0.2em' }}
              />
            </div>
            <div className="timer-actions">
              <button className="timer-start" onClick={handleStart} disabled={busy}>
                {busy ? 'Starting…' : 'Start New Timer'}
              </button>
            </div>
          </div>
        )}

        <div className="timer-information">
          <h3>How it works</h3>
          <p>
            Starting requires your PIN (verified on server). Check-in clears the
            active timer without PIN. If a timer expires, the backend records an
            emergency event and creates simulated notification records only (no
            real SMS, WhatsApp, email, or phone calls).
          </p>
        </div>
      </main>
    </div>
  );
}

export default SafetyTimer;
