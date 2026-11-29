
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './PinLogin.css';

function PinLogin() {
  const navigate = useNavigate();

  const [pin, setPin] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();

    const normalPin = localStorage.getItem('normalPin');
    const duressPin = localStorage.getItem('duressPin');

    if (!normalPin || !duressPin) {
      setMessage('Please configure your security PINs first.');
      return;
    }

    if (pin === normalPin) {
      navigate('/dashboard');
      return;
    }

    if (pin === duressPin) {
      try {
        // Get saved trusted contacts
        const savedContacts = JSON.parse(
          localStorage.getItem('trustedContacts') || '[]'
        );

        // Prepare emergency escalation record
        const emergencyRecord = {
          id: Date.now().toString(),
          type: 'DURESS_PIN_ALERT',
          triggeredAt: new Date().toISOString(),

          status: 'PREPARED',
          deliveryStatus: 'PENDING_BACKEND_INTEGRATION',

          message:
            'Emergency alert: A Duress PIN has been entered. Please contact the user and check their safety.',

          channels: {
            sms: 'PENDING',
            whatsapp: 'PENDING'
          },

          contacts: savedContacts.map((contact) => ({
            name: contact.name,
            phone: contact.phone,
            relationship: contact.relationship
          })),

          location: null
        };

        // Save latest emergency record
        localStorage.setItem(
          'pendingEmergencyEscalation',
          JSON.stringify(emergencyRecord)
        );

        // Save escalation history
        const savedHistory = JSON.parse(
          localStorage.getItem('emergencyEscalationHistory') || '[]'
        );

        savedHistory.unshift(emergencyRecord);

        localStorage.setItem(
          'emergencyEscalationHistory',
          JSON.stringify(savedHistory)
        );

        // Open Discreet Mode
        navigate('/discreet-mode');

      } catch (error) {
        setMessage(
          'Unable to prepare emergency alert. Please check your saved contacts.'
        );
      }

      return;
    }

    setMessage('Incorrect PIN. Please try again.');
    setPin('');
  };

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

          <button type="submit">
            Continue →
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

