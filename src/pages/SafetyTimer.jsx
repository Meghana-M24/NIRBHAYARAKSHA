import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './SafetyTimer.css';

function SafetyTimer() {
  const navigate = useNavigate();

  const [minutes, setMinutes] = useState(5);
  const [seconds, setSeconds] = useState(0);
  const [selectedDuration, setSelectedDuration] = useState(5);
  const [isRunning, setIsRunning] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  const timerOptions = [
    { label: '5 min', value: 5 },
    { label: '30 min', value: 30 },
    { label: '1 hour', value: 60 },
    { label: '2 hours', value: 120 },
    { label: '3 hours', value: 180 }
  ];

  useEffect(() => {
    if (!isRunning) return;

    const timer = setInterval(() => {
      if (minutes === 0 && seconds === 0) {
        setIsRunning(false);
        setIsCompleted(true);
      } else if (seconds === 0) {
        setMinutes(prev => prev - 1);
        setSeconds(59);
      } else {
        setSeconds(prev => prev - 1);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isRunning, minutes, seconds]);

  const startTimer = () => {
    if (minutes === 0 && seconds === 0) {
      setMinutes(selectedDuration);
      setSeconds(0);
    }

    setIsCompleted(false);
    setIsRunning(true);
  };

  const pauseTimer = () => {
    setIsRunning(false);
  };

  const resetTimer = () => {
    setIsRunning(false);
    setIsCompleted(false);
    setMinutes(selectedDuration);
    setSeconds(0);
  };

  const selectTime = (value) => {
    setSelectedDuration(value);
    setMinutes(value);
    setSeconds(0);
    setIsRunning(false);
    setIsCompleted(false);
  };

  const formatTime = value =>
    String(value).padStart(2, '0');

  return (
    <div className="timer-page">

      <nav className="timer-navbar">
        <h2>NIRBHAYARAKSHA</h2>

        <button onClick={() => navigate('/dashboard')}>
          ← Dashboard
        </button>
      </nav>

      <main className="timer-container">

        <span className="timer-tag">PERSONAL SAFETY</span>

        <h1>Safety Timer</h1>

        <p className="timer-description">
          Set a timer for your journey or activity.
          Stay mindful of your safety.
        </p>

        <div className="timer-card">

          <div className="timer-icon">⏱</div>

          <h2>
            {formatTime(minutes)}:{formatTime(seconds)}
          </h2>

          <p>
            {isCompleted
              ? 'Your safety timer has ended.'
              : isRunning
              ? 'Your timer is running.'
              : 'Your timer is ready.'}
          </p>

          {!isRunning && !isCompleted && (
            <div className="timer-options">

              {timerOptions.map(option => (
                <button
                  key={option.value}
                  className={
                    selectedDuration === option.value
                      ? 'selected'
                      : ''
                  }
                  onClick={() => selectTime(option.value)}
                >
                  {option.label}
                </button>
              ))}

            </div>
          )}

          <div className="timer-actions">

            {!isRunning && !isCompleted && (
              <button
                className="timer-start"
                onClick={startTimer}
              >
                Start Timer
              </button>
            )}

            {isRunning && (
              <button
                className="timer-pause"
                onClick={pauseTimer}
              >
                Pause Timer
              </button>
            )}

            {(isRunning || isCompleted ||
              minutes !== selectedDuration || seconds !== 0) && (
              <button
                className="timer-reset"
                onClick={resetTimer}
              >
                Reset
              </button>
            )}

          </div>

          {isCompleted && (
            <div className="timer-completed">

              <h3>⏰ Time is up!</h3>

              <p>
                Have you reached your destination safely?
                Please confirm using your security PIN.
              </p>

              <button
                className="timer-start"
                onClick={() => navigate('/pin-login')}
              >
                Enter Security PIN →
              </button>

            </div>
          )}

        </div>

        <div className="timer-information">

          <h3>How does Safety Timer help?</h3>

          <p>
            Set a time before travelling or going somewhere alone.
            When the timer ends, confirm your safety using
            your Normal PIN or Duress PIN.
          </p>

          <p className="timer-note">
            If you enter your Normal PIN, your Dashboard opens.
            If you enter your Duress PIN, an emergency escalation
            record is prepared and Discreet Mode opens.
          </p>

        </div>

      </main>
    </div>
  );
}

export default SafetyTimer;

