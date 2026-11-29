import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { verifyPin } from '../lib/pin';
import './PinLogin.css';

function PinLogin() {
  const navigate = useNavigate();

  const [pin, setPin] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage('');
    setLoading(true);

    try {
      await verifyPin(pin);
      navigate('/dashboard');
    } catch (err) {
      const remaining = err.data?.attemptsRemaining;

      if (err.status === 423) {
        setMessage('PIN is locked. Please try again later.');
      } else if (err.status === 400) {
        setMessage('Please configure your security PINs first.');
      } else if (remaining) {
        setMessage(`Incorrect PIN. ${remaining} attempts remaining.`);
      } else {
        setMessage(err.message || 'Unable to verify your PIN.');
      }

      setPin('');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pin-login-page">

      <div className="pin-login-card">

        <div className="pin-login-icon">🔐</div>

        <h1>Secure PIN Login</h1>

        <p>Enter your 4-digit security PIN to continue.</p>

        <form onSubmit={handleSubmit}>

          <input
            type="password"
            inputMode="numeric"
            maxLength="4"
            placeholder="Enter your PIN"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ''));
              setMessage('');
            }}
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? 'Checking…' : 'Continue →'}
          </button>

        </form>

        {message && (
          <p className="pin-login-message">{message}</p>
        )}

        <button
          type="button"
          className="pin-login-back"
          onClick={() => navigate('/dual-pin-security')}
        >
          ← Back to PIN Settings
        </button>

      </div>

    </div>
  );
}

export default PinLogin;
