import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './EmergencyEscalation.css';

function EmergencyEscalation() {
  const navigate = useNavigate();
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    const savedAlert = localStorage.getItem(
      'pendingEmergencyEscalation'
    );

    if (savedAlert) {
      try {
        setAlert(JSON.parse(savedAlert));
      } catch {
        setAlert(null);
      }
    }
  }, []);

  if (!alert) {
    return (
      <div className="escalation-page">
        <div className="escalation-card">
          <h2>No Emergency Alert Found</h2>
          <p>Enter the Duress PIN to prepare an escalation record.</p>
          <button onClick={() => navigate('/pin-login')}>
            Go to PIN Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="escalation-page">
      <div className="escalation-card">
        <div className="escalation-icon">🚨</div>

        <h1>Emergency Escalation</h1>

        <p className="escalation-description">
          A Duress PIN was entered. The emergency alert
          has been prepared for trusted contacts.
        </p>

        <div className="escalation-status">
          <span>Alert Status</span>
          <strong>Pending Backend Integration</strong>
        </div>

        <h3>Notification Channels</h3>

        <div className="channel-item">
          <span>📩 SMS</span>
          <strong>Pending</strong>
        </div>

        <div className="channel-item">
          <span>💬 WhatsApp</span>
          <strong>Pending</strong>
        </div>

        <h3>Trusted Contacts ({alert.contacts.length})</h3>

        {alert.contacts.length === 0 ? (
          <p>No trusted contacts found.</p>
        ) : (
          alert.contacts.map((contact, index) => (
            <div className="contact-item" key={index}>
              <strong>{contact.name}</strong>
              <span>{contact.phone}</span>
              <small>{contact.relationship}</small>
            </div>
          ))
        )}

        <p className="escalation-note">
          This is a frontend demonstration. No SMS or
          WhatsApp messages have been sent.
        </p>

        <button onClick={() => navigate('/discreet-mode')}>
          Return to Discreet Mode
        </button>
      </div>
    </div>
  );
}

export default EmergencyEscalation;

