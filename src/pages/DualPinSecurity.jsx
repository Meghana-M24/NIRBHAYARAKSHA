import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { getCurrentUser } from '../lib/auth';
import { setupPin } from '../lib/pin';
import './DualPinSecurity.css';

function DualPinSecurity() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [normalPin, setNormalPin] = useState('');
  const [duressPin, setDuressPin] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((user) => {
        if (!active) return;
        if (!user) { navigate('/login'); return; }
        setIsConfigured(Boolean(user.pinConfigured));
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) { navigate('/login'); return; }
        setError('Could not load your PIN status.');
        setLoading(false);
      });
    return () => { active = false; };
  }, [navigate]);

  async function handleSave(e) {
    e.preventDefault();
    setMessage(''); setError('');
    if (!/^\d{4}$/.test(normalPin) || !/^\d{4}$/.test(duressPin)) {
      setError('Both PINs must contain exactly 4 digits.'); return;
    }
    if (normalPin === duressPin) {
      setError('Normal PIN and Duress PIN must be different.'); return;
    }
    if (!password) {
      setError('Enter your account password to set your PINs.'); return;
    }
    try {
      await setupPin({ password, pin: normalPin, duressPin });
      setIsConfigured(true);
      setPassword(''); setNormalPin(''); setDuressPin('');
      setMessage('Your security PINs have been saved securely.');
    } catch (err) {
      setError(err.message || 'Unable to save your PINs.');
    }
  }

  return (
    <div className="dual-pin-page">
      <div className="dual-pin-card">
        <div className="pin-setting-icon">🔐</div>
        <h1>Dual PIN Security</h1>
        <p>Protect your account with two different security PINs. Stored hashed on the server.</p>

        {isConfigured ? (
          <div className="pin-configured-section">
            <div className="pin-success-icon">✓</div>
            <h2>PINs Configured Successfully!</h2>
            <p>Your PINs are set on the server.</p>
            <button type="button" onClick={() => navigate('/pin-login')}>Test PIN Login →</button>
          </div>
        ) : (
          <form onSubmit={handleSave}>
            <label>Account Password</label>
            <input type="password" placeholder="Enter your account password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <label>Normal PIN</label>
            <input type="password" inputMode="numeric" maxLength="4" placeholder="Enter 4-digit Normal PIN" value={normalPin} onChange={(e) => setNormalPin(e.target.value.replace(/\D/g, ''))} required />
            <label>Duress PIN</label>
            <input type="password" inputMode="numeric" maxLength="4" placeholder="Enter 4-digit Duress PIN" value={duressPin} onChange={(e) => setDuressPin(e.target.value.replace(/\D/g, ''))} required />
            <button type="submit" disabled={loading}>{loading ? 'Loading…' : 'Save PINs'}</button>
          </form>
        )}

        {error && <p className="pin-message">{error}</p>}
        {message && <p className="pin-message">{message}</p>}

        <p className="pin-note">
          PINs are never stored in plain text in the browser. Duress verification succeeds silently server-side; client cannot distinguish which PIN was used.
        </p>
      </div>
    </div>
  );
}

export default DualPinSecurity;
