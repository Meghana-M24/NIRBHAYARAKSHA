import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './DualPinSecurity.css';

function DualPinSecurity() {
  const navigate = useNavigate();

  const [normalPin, setNormalPin] = useState('');
  const [duressPin, setDuressPin] = useState('');
  const [message, setMessage] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);

  useEffect(() => {
    const savedNormalPin = localStorage.getItem('normalPin');
    const savedDuressPin = localStorage.getItem('duressPin');

    if (savedNormalPin && savedDuressPin) {
      setIsConfigured(true);
    }
  }, []);

  const handleSave = (e) => {
    e.preventDefault();

    if (normalPin.length !== 4 || duressPin.length !== 4) {
      setMessage('Both PINs must contain exactly 4 digits.');
      return;
    }

    if (normalPin === duressPin) {
      setMessage('Normal PIN and Duress PIN must be different.');
      return;
    }

    localStorage.setItem('normalPin', normalPin);
    localStorage.setItem('duressPin', duressPin);

    setIsConfigured(true);
    setNormalPin('');
    setDuressPin('');
    setMessage('Your security PINs have been saved successfully!');
  };

  const handleReset = () => {
    const confirmReset = window.confirm(
      'Are you sure you want to reset your security PINs?'
    );

    if (confirmReset) {
      localStorage.removeItem('normalPin');
      localStorage.removeItem('duressPin');

      setIsConfigured(false);
      setNormalPin('');
      setDuressPin('');
      setMessage('Your PIN settings have been reset.');
    }
  };

  return (
    <div className="dual-pin-page">
      <div className="dual-pin-card">

        <div className="pin-setting-icon">🔐</div>

        <h1>Dual PIN Security</h1>

        <p>
          Protect your account with two different security PINs.
        </p>

        {isConfigured ? (
          <div className="pin-configured-section">

            <div className="pin-success-icon">✓</div>

            <h2>PINs Configured Successfully!</h2>

            <p>
              Your Normal PIN and Duress PIN are saved.
              You don't need to configure them again.
            </p>

            <button
              type="button"
              onClick={() => navigate('/pin-login')}
            >
              Test PIN Login →
            </button>

            <button
              type="button"
              className="reset-pin-button"
              onClick={handleReset}
            >
              Reset PIN Settings
            </button>

          </div>
        ) : (
          <form onSubmit={handleSave}>

            <label>Normal PIN</label>

            <input
              type="password"
              inputMode="numeric"
              maxLength="4"
              placeholder="Enter 4-digit Normal PIN"
              value={normalPin}
              onChange={(e) =>
                setNormalPin(e.target.value.replace(/\D/g, ''))
              }
              required
            />

            <label>Duress PIN</label>

            <input
              type="password"
              inputMode="numeric"
              maxLength="4"
              placeholder="Enter 4-digit Duress PIN"
              value={duressPin}
              onChange={(e) =>
                setDuressPin(e.target.value.replace(/\D/g, ''))
              }
              required
            />

            <button type="submit">
              Save PINs
            </button>

          </form>
        )}

        {message && (
          <p className="pin-message">{message}</p>
        )}

        <p className="pin-note">
          Frontend demonstration only. PINs are stored in
          browser localStorage and are not encrypted.
          Do not use real PINs.
        </p>

      </div>
    </div>
  );
}

export default DualPinSecurity;

