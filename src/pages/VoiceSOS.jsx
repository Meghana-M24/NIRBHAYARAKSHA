
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import './VoiceSOS.css';

function VoiceSOS() {
  const navigate = useNavigate();

  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return 'Voice recognition is not supported in this browser. Try Google Chrome.';
    }
    return 'Press the microphone and say your safety command.';
  });
  const [countdown, setCountdown] = useState(null);
  const [status, setStatus] = useState(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    return SpeechRecognition ? 'idle' : 'unsupported';
  });

  const recognitionRef = useRef(null);
  const countdownRef = useRef(null);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      return undefined;
    }

    const recognition = new SpeechRecognition();

    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-IN';

    recognition.onresult = (event) => {
      const spokenText = event.results[0][0].transcript.toLowerCase();

      const commands = [
        'help me',
        'nirbhaya sos',
        'i need help',
        'emergency help',
      ];

      const commandFound = commands.some((command) =>
        spokenText.includes(command)
      );

      setListening(false);

      if (commandFound) {
        setStatus('detected');
        setMessage(`Command detected: "${spokenText}"`);
      } else {
        setMessage(`We heard: "${spokenText}". Try saying "Help me".`);
      }
    };

    recognition.onerror = (event) => {
      setListening(false);

      if (event.error === 'not-allowed') {
        setMessage('Microphone permission was denied. Allow microphone access and try again.');
      } else {
        setMessage('Could not recognize your voice. Please try again.');
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.stop();

      if (countdownRef.current) {
        clearInterval(countdownRef.current);
      }
    };
  }, []);

  function startListening() {
    if (!recognitionRef.current) {
      setMessage('Voice recognition is not available in this browser.');
      return;
    }

    setStatus('listening');
    setMessage('Listening... Say "Help me" or "Nirbhaya SOS".');

    try {
      recognitionRef.current.start();
      setListening(true);
    } catch {
      setListening(false);
      setMessage('Voice recognition is already active. Please try again.');
    }
  }

  function stopListening() {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }

    setListening(false);
    setStatus('idle');
    setMessage('Listening stopped. You can try again.');
  }

  function startCountdown() {
    setStatus('countdown');
    setCountdown(5);
    setMessage('SOS activation is starting. Cancel if this was accidental.');

    let remaining = 5;

    countdownRef.current = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);

      if (remaining <= 0) {
        clearInterval(countdownRef.current);
        countdownRef.current = null;
        setStatus('completed');
        setMessage('SOS demo activated. No emergency alert has been sent.');
      }
    }, 1000);
  }

  function cancelSOS() {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }

    setCountdown(null);
    setStatus('idle');
    setMessage('SOS activation cancelled.');
  }

  function resetPage() {
    cancelSOS();
    setMessage('Press the microphone and say your safety command.');
  }

  return (
    <div className="voice-sos-page">

      <header className="voice-sos-header">
        <button onClick={() => navigate('/dashboard')}>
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

        {status === 'idle' || status === 'listening' || status === 'unsupported' ? (
          <button
            className="voice-mic-button"
            onClick={listening ? stopListening : startListening}
            disabled={status === 'unsupported'}
          >
            {listening ? '■ Stop Listening' : '🎙️ Start Listening'}
          </button>
        ) : null}

        {status === 'detected' && (
          <div className="voice-confirmation">
            <h3>Safety command detected!</h3>
            <p>Do you want to start the SOS countdown?</p>

            <div className="voice-action-buttons">
              <button onClick={startCountdown}>
                Confirm SOS
              </button>

              <button onClick={cancelSOS}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {status === 'countdown' && (
          <div className="voice-countdown">
            <h2>{countdown}</h2>
            <p>Starting SOS activation...</p>

            <button onClick={cancelSOS}>
              Cancel SOS
            </button>
          </div>
        )}

        {status === 'completed' && (
          <div className="voice-completed">
            <h3>Demo SOS Activated</h3>
            <p>No emergency alert has been sent.</p>

            <button onClick={resetPage}>
              Try Again
            </button>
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
          Demo feature. Microphone permission and a supported browser
          are required. This feature does not send emergency alerts
          or work reliably in the background.
        </p>

      </main>
    </div>
  );
}

export default VoiceSOS;

