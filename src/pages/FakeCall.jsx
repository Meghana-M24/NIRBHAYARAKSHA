import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './FakeCall.css';

function FakeCall() {
  const navigate = useNavigate();

  const [callerName, setCallerName] = useState('Mom');
  const [status, setStatus] = useState('setup');
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let timer;

    if (status === 'connected') {
      timer = setInterval(() => {
        setSeconds((previous) => previous + 1);
      }, 1000);
    }

    return () => clearInterval(timer);
  }, [status]);

  function startFakeCall() {
    if (callerName.trim() === '') {
      alert('Please enter a caller name.');
      return;
    }

    setSeconds(0);
    setStatus('incoming');
  }

  function acceptCall() {
    setStatus('connected');
  }

  function endCall() {
    setStatus('ended');
  }

  function resetCall() {
    setStatus('setup');
    setSeconds(0);
  }

  function formatTime(time) {
    const minutes = Math.floor(time / 60);
    const remainingSeconds = time % 60;

    return `${String(minutes).padStart(2, '0')}:${String(
      remainingSeconds
    ).padStart(2, '0')}`;
  }

  return (
    <div className="fake-call-page">

      <div className="fake-call-header">
        <button onClick={() => navigate('/dashboard')}>
          ← Dashboard
        </button>

        <h2>NIRBHAYARAKSHA</h2>
      </div>

      <div className="fake-call-card">

        {status === 'setup' && (
          <>
            <div className="fake-call-icon">📞</div>

            <h1>Fake Call</h1>

            <p>
              Simulate an incoming call whenever you need
              a reason to leave an uncomfortable situation.
            </p>

            <label>Caller Name</label>

            <input
              type="text"
              value={callerName}
              onChange={(e) => setCallerName(e.target.value)}
              placeholder="Enter caller name"
            />

            <button
              className="start-fake-call"
              onClick={startFakeCall}
            >
              Simulate Incoming Call
            </button>
          </>
        )}

        {status === 'incoming' && (
          <>
            <p className="call-status">INCOMING CALL</p>

            <div className="caller-avatar">👤</div>

            <h1>{callerName}</h1>

            <p>Mobile Call</p>

            <div className="call-buttons">
              <button
                className="accept-call"
                onClick={acceptCall}
              >
                ✓
              </button>

              <button
                className="decline-call"
                onClick={endCall}
              >
                ✕
              </button>
            </div>

            <p className="call-hint">
              Accept to simulate a conversation or decline to end.
            </p>
          </>
        )}

        {status === 'connected' && (
          <>
            <div className="caller-avatar">👤</div>

            <h1>{callerName}</h1>

            <p className="connected-status">Call in progress</p>

            <h2 className="call-duration">
              {formatTime(seconds)}
            </h2>

            <button
              className="decline-call end-call"
              onClick={endCall}
            >
              End Call
            </button>
          </>
        )}

        {status === 'ended' && (
          <>
            <div className="fake-call-icon">📴</div>

            <h1>Call Ended</h1>

            <p>Your simulated call has ended.</p>

            <button
              className="start-fake-call"
              onClick={resetCall}
            >
              Start Another Fake Call
            </button>
          </>
        )}

        <p className="fake-call-note">
          Demo feature only. This does not place or receive
          a real phone call.
        </p>

      </div>
    </div>
  );
}

export default FakeCall;

