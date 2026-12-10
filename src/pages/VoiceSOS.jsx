import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { triggerSos } from '../lib/sos';
import './VoiceSOS.css';

const PIN_PATTERN = /^\d{4}$/;
const COUNTDOWN_SECONDS = 5;

function VoiceSOS() {
  const navigate = useNavigate();
  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;
  const unsupported = !SpeechRecognition;

  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState(
    unsupported
      ? 'Voice recognition is not supported in this browser. Try Google Chrome.'
      : 'Press the microphone and say your safety command.'
  );
  const [status, setStatus] = useState(unsupported ? 'unsupported' : 'idle');
  const [countdownVal, setCountdownVal] = useState(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sosResult, setSosResult] = useState(null);

  const recognitionRef = useRef(null);
  const countdownRef = useRef(null);
  const submittingRef = useRef(false);
  const pinInputRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-IN';

    recognition.onresult = (event) => {
      const spokenText = (event.results?.[0]?.[0]?.transcript || '').toLowerCase();
      const commands = ['help me', 'nirbhaya sos', 'i need help', 'emergency help'];
      const commandFound = commands.some((command) => spokenText.includes(command));
      setListening(false);
      if (commandFound) {
        setStatus('detected');
        setMessage(`Command detected: "${spokenText}"`);
      } else {
        setStatus('idle');
        setMessage(`We heard: "${spokenText}". Try saying "Help me".`);
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      setStatus('idle');
      if (event.error === 'not-allowed') {
        setMessage('Microphone permission was denied. Allow microphone access and try again.');
      } else if (event.error === 'no-speech') {
        setMessage('No speech was detected. Please try again.');
      } else {
        setMessage('Could not recognize your voice. Please try again.');
      }
    };

    recognition.onend = () => {
      setListening(false);
    };
    recognitionRef.current = recognition;

    return () => {
      try {
        recognition.stop();
      } catch {
        /* ignore */
      }
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [SpeechRecognition]);

  function stopRecognition() {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* ignore */
      }
    }
    setListening(false);
  }

  function startListening() {
    if (submittingRef.current) return;
    if (!recognitionRef.current) {
      setMessage('Voice recognition is not available in this browser.');
      return;
    }
    setSosResult(null);
    setPinError('');
    setStatus('listening');
    setMessage('Listening... Say "Help me" or "Nirbhaya SOS".');
    try {
      recognitionRef.current.start();
      setListening(true);
    } catch {
      setListening(false);
      setStatus('idle');
      setMessage('Voice recognition is already active. Please try again.');
    }
  }

  function stopListening() {
    stopRecognition();
    setStatus('idle');
    setMessage('Listening stopped. You can try again.');
  }

  function clearCountdown() {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }

  function resetSensitiveState() {
    setPin('');
    setPinError('');
  }

  function cancelFlow() {
    if (submittingRef.current) return;
    clearCountdown();
    stopRecognition();
    resetSensitiveState();
    setCountdownVal(null);
    setSubmitting(false);
    setSosResult(null);
    setStatus(unsupported ? 'unsupported' : 'idle');
    setMessage('SOS activation cancelled.');
  }

  function resetPage() {
    if (submittingRef.current) return;
    clearCountdown();
    stopRecognition();
    resetSensitiveState();
    setCountdownVal(null);
    setSubmitting(false);
    setSosResult(null);
    setStatus(unsupported ? 'unsupported' : 'idle');
    setMessage(
      unsupported
        ? 'Voice recognition is not supported in this browser. Try Google Chrome.'
        : 'Press the microphone and say your safety command.'
    );
  }

  function handleConfirmSOS() {
    if (submittingRef.current) return;
    setPinError('');
    setSosResult(null);
    setStatus('pin_entry');
    setMessage('Enter your 4-digit PIN to confirm SOS activation.');
  }

  function handlePinChange(event) {
    const next = event.target.value.replace(/\D/g, '').slice(0, 4);
    setPin(next);
    if (pinError) setPinError('');
  }

  function startCountdown() {
    if (submittingRef.current) return;
    if (!PIN_PATTERN.test(pin)) {
      setPinError('Enter your 4-digit PIN (exactly 4 digits).');
      return;
    }

    setPinError('');
    setSosResult(null);
    setStatus('countdown');
    setCountdownVal(COUNTDOWN_SECONDS);
    setMessage('SOS activation is starting. Cancel if this was accidental.');

    let remaining = COUNTDOWN_SECONDS;
    clearCountdown();
    countdownRef.current = setInterval(() => {
      remaining -= 1;
      setCountdownVal(remaining);
      if (remaining <= 0) {
        clearCountdown();
        submitSOS();
      }
    }, 1000);
  }

  async function submitSOS() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setStatus('submitting');
    setMessage('Submitting SOS request...');

    const pinForRequest = pin;

    try {
      const res = await triggerSos({
        pin: pinForRequest,
        message: 'Voice-activated SOS triggered from NIRBHAYARAKSHA app.',
      });

      if (!mountedRef.current) return;

      const notifications = res?.notifications || {};
      const notificationCount =
        typeof notifications.count === 'number' ? notifications.count : 0;
      const notificationStatus = notifications.status || 'unknown';
      const eventCreated = Boolean(res?.event?.id);

      setSosResult({
        ok: true,
        eventCreated,
        notificationStatus,
        notificationCount,
        serverMessage: res?.message || 'SOS request processed.',
      });
      setStatus('completed');
      setMessage('SOS request processed by the server.');
    } catch (err) {
      if (!mountedRef.current) return;

      const statusCode = err?.status;
      const serverMessage = err?.message || 'Failed to send SOS.';

      let friendly = serverMessage;
      if (statusCode === 401) {
        friendly = serverMessage || 'Invalid PIN.';
      } else if (statusCode === 400 && /not configured/i.test(serverMessage)) {
        friendly = serverMessage;
      } else if (statusCode === 423) {
        friendly = serverMessage || 'PIN is temporarily locked. Try again later.';
      } else if (!statusCode) {
        friendly = serverMessage || 'Cannot reach the server. Check your connection and try again.';
      }

      setSosResult({
        ok: false,
        statusCode,
        serverMessage: friendly,
      });
      setStatus('error');
      setMessage('SOS was not completed.');
    } finally {
      if (mountedRef.current) {
        // Clear PIN from frontend state after submission (success or failure).
        setPin('');
        setPinError('');
        setCountdownVal(null);
        setSubmitting(false);
      }
      submittingRef.current = false;
    }
  }

  const showMicButton =
    status === 'idle' || status === 'listening' || status === 'unsupported';

  const notificationStatusLabel = (result) => {
    if (!result) return '';
    if (result.notificationStatus === 'created') {
      return 'Notification records created (simulated).';
    }
    if (result.notificationStatus === 'failed') {
      return 'Emergency event was created, but notification record creation failed.';
    }
    return `Notification status: ${result.notificationStatus}.`;
  };

  return (
    <div className="voice-sos-page">
      <header className="voice-sos-header">
        <button type="button" onClick={() => navigate('/dashboard')} disabled={submitting}>
          ← Dashboard
        </button>
        <h2>NIRBHAYARAKSHA</h2>
      </header>

      <main className="voice-sos-card">
        <div className="voice-sos-icon">🎙️</div>
        <p className="voice-sos-label">VOICE SAFETY ASSISTANT</p>
        <h1>Voice-Activated SOS</h1>
        <p className="voice-sos-description">
          Use your voice to begin the emergency SOS activation process.
        </p>

        <div className={`voice-status ${listening ? 'active' : ''}`}>
          {listening ? '🔴 Listening...' : '🎤 Voice assistant'}
        </div>

        {showMicButton ? (
          <button
            type="button"
            className="voice-mic-button"
            onClick={listening ? stopListening : startListening}
            disabled={status === 'unsupported' || submitting}
          >
            {listening ? '■ Stop Listening' : '🎙️ Start Listening'}
          </button>
        ) : null}

        {status === 'detected' && (
          <div className="voice-confirmation">
            <h3>Safety command detected!</h3>
            <p>Do you want to start the SOS process?</p>
            <div className="voice-action-buttons">
              <button type="button" onClick={handleConfirmSOS}>
                Confirm SOS
              </button>
              <button type="button" onClick={cancelFlow}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {status === 'pin_entry' && (
          <div className="voice-confirmation">
            <h3>Confirm with your PIN</h3>
            <p>Enter your 4-digit PIN to continue. A 5-second countdown will start after validation.</p>
            <div className="voice-pin-field">
              <label htmlFor="voice-sos-pin">4-digit PIN</label>
              <input
                id="voice-sos-pin"
                ref={pinInputRef}
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                placeholder="••••"
                value={pin}
                onChange={handlePinChange}
                disabled={submitting}
              />
            </div>
            {pinError ? <p className="voice-error" role="alert">{pinError}</p> : null}
            <div className="voice-action-buttons">
              <button type="button" onClick={startCountdown} disabled={submitting}>
                Start 5-Second Countdown
              </button>
              <button type="button" onClick={cancelFlow} disabled={submitting}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {status === 'countdown' && (
          <div className="voice-countdown">
            <h2>{countdownVal}</h2>
            <p>Starting SOS activation...</p>
            <button type="button" onClick={cancelFlow} disabled={submitting}>
              Cancel SOS
            </button>
          </div>
        )}

        {status === 'submitting' && (
          <div className="voice-countdown">
            <h2>...</h2>
            <p>Submitting SOS request. Please wait.</p>
          </div>
        )}

        {status === 'completed' && sosResult?.ok && (
          <div className="voice-completed">
            <h3>SOS Recorded</h3>
            <p className="voice-result-line">
              <strong>Emergency event:</strong>{' '}
              {sosResult.eventCreated ? 'Created successfully.' : 'Processed.'}
            </p>
            <p className="voice-result-line">
              <strong>Simulated notification records:</strong> {sosResult.notificationCount}
            </p>
            <p className="voice-result-line">{notificationStatusLabel(sosResult)}</p>
            <p className="voice-result-line voice-result-note">
              No real SMS, WhatsApp, email, or phone calls are sent. This creates backend emergency/notification records only.
            </p>
            <button type="button" onClick={resetPage} disabled={submitting}>
              Start Over
            </button>
          </div>
        )}

        {status === 'error' && sosResult && !sosResult.ok && (
          <div className="voice-completed voice-result-error">
            <h3>SOS Not Completed</h3>
            <p className="voice-result-line">
              <strong>Reason:</strong> {sosResult.serverMessage}
            </p>
            {sosResult.statusCode === 423 ? (
              <p className="voice-result-line">Your PIN is temporarily locked. Wait for the lock period and try again.</p>
            ) : null}
            {sosResult.statusCode === 401 ? (
              <p className="voice-result-line">The PIN was incorrect. You can try again.</p>
            ) : null}
            {sosResult.statusCode === 400 && /not configured/i.test(sosResult.serverMessage || '') ? (
              <p className="voice-result-line">Set up your PIN in the app before using SOS.</p>
            ) : null}
            {!sosResult.statusCode ? (
              <p className="voice-result-line">Check your connection/server and try again.</p>
            ) : null}
            <p className="voice-result-line voice-result-note">
              No real SMS, WhatsApp, email, or phone calls were sent.
            </p>
            <div className="voice-action-buttons">
              <button type="button" onClick={resetPage} disabled={submitting}>
                Try Again
              </button>
              <button type="button" onClick={() => navigate('/dashboard')} disabled={submitting}>
                Dashboard
              </button>
            </div>
          </div>
        )}

        <p className="voice-message">{message}</p>

        <div className="voice-commands">
          <h3>Available Voice Commands</h3>
          <p>"Help me"</p>
          <p>"Nirbhaya SOS"</p>
          <p>"I need help"</p>
          <p>"Emergency help"</p>
        </div>

        <p className="voice-safety-note">
          Microphone permission and a supported browser are required. When you confirm and enter your PIN, this
          creates a real backend SOS emergency record and simulated notification records for your trusted contacts.
          No real SMS, WhatsApp, email, or phone calls are sent.
        </p>
      </main>
    </div>
  );
}

export default VoiceSOS;
