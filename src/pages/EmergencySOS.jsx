import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './EmergencySOS.css';

function EmergencySOS() {
  const navigate = useNavigate();

  const [showConfirmation, setShowConfirmation] = useState(false);
  const [sosActive, setSosActive] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [sosCompleted, setSosCompleted] = useState(false);

  const [contacts] = useState(() => {
    try {
      const saved = localStorage.getItem('trustedContacts');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!sosActive || countdown === 0) return;

    const timer = setTimeout(() => {
      setCountdown(prev => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [sosActive, countdown]);

  useEffect(() => {
    if (sosActive && countdown === 0) {
      setSosActive(false);
      setSosCompleted(true);
    }
  }, [sosActive, countdown]);

  const activateSOS = () => {
    setShowConfirmation(false);
    setSosCompleted(false);
    setCountdown(5);
    setSosActive(true);
  };

  const cancelSOS = () => {
    setShowConfirmation(false);
    setSosActive(false);
    setSosCompleted(false);
    setCountdown(5);
  };

  return (
    <div className="sos-page">

      {/* NAVBAR */}
      <nav className="sos-navbar">
        <h2>NIRBHAYARAKSHA</h2>

        <button onClick={() => navigate('/dashboard')}>
          ← Dashboard
        </button>
      </nav>

      <main className="sos-container">

        {/* HEADER */}
        <div className="sos-heading">
          <span className="sos-tag">YOUR SAFETY MATTERS</span>

          <h1>Emergency Assistance</h1>

          <p className="sos-description">
            If you feel unsafe or need immediate assistance,
            use the emergency SOS feature.
          </p>
        </div>

        {/* SOS BUTTON */}
        <div className="sos-action-area">

          <div className="sos-circle">
            <button
              className="sos-main-button"
              onClick={() => setShowConfirmation(true)}
              disabled={sosActive || sosCompleted}
            >
              <strong>SOS</strong>
              <span>EMERGENCY</span>
            </button>
          </div>

          <p className="sos-button-hint">
            Press the button to request emergency assistance
          </p>

        </div>

        {/* CONFIRMATION */}
        {showConfirmation && (
          <div className="sos-alert sos-confirmation">

            <h2>Are you sure?</h2>

            <p>
              You are about to activate Emergency SOS.
              A 5-second countdown will begin after confirmation.
            </p>

            <div className="sos-actions">
              <button
                className="sos-confirm-button"
                onClick={activateSOS}
              >
                Yes, Activate SOS
              </button>

              <button
                className="sos-cancel-button"
                onClick={() => setShowConfirmation(false)}
              >
                Go Back
              </button>
            </div>

          </div>
        )}

        {/* COUNTDOWN */}
        {sosActive && (
          <div className="sos-alert sos-countdown">

            <h2>Emergency activation countdown</h2>

            <div className="sos-count-number">
              {countdown}
            </div>

            <p>
              Emergency workflow is being prepared.
              Cancel if this was accidental.
            </p>

            <button
              className="sos-cancel-button"
              onClick={cancelSOS}
            >
              Cancel Emergency
            </button>

          </div>
        )}

        {/* COMPLETED */}
        {sosCompleted && (
          <div className="sos-alert sos-completed">

            <h2>Countdown completed</h2>

            <p>
              The frontend countdown has finished.
              No emergency alert has been sent yet.
              Backend integration is required to notify your contacts.
            </p>

            <button
              className="sos-cancel-button"
              onClick={cancelSOS}
            >
              Reset SOS
            </button>

          </div>
        )}

        {/* CONTACTS */}
        <section className="sos-contacts">

          <div className="sos-section-heading">
            <h2>Emergency Contacts</h2>

            <p>
              Your trusted people who can support you.
            </p>
          </div>

          {contacts.length === 0 ? (

            <div className="sos-empty-contacts">

              <h3>No contacts added yet</h3>

              <p>
                Add trusted people to your safety circle.
              </p>

              <button
                onClick={() => navigate('/trusted-contacts')}
              >
                + Add Trusted Contacts
              </button>

            </div>

          ) : (

            <div className="sos-contact-list">

              {contacts.map((contact, index) => (

                <div className="sos-contact-card" key={index}>

                  <div className="sos-contact-avatar">
                    {contact.name?.charAt(0).toUpperCase() || '?'}
                  </div>

                  <div className="sos-contact-details">
                    <h3>{contact.name}</h3>
                    <p>{contact.phone}</p>
                    <span>{contact.relationship}</span>
                  </div>

                  <a
                    className="sos-call-button"
                    href={`tel:${contact.phone}`}
                  >
                    📞 Call
                  </a>

                </div>

              ))}

            </div>

          )}

        </section>

        {/* INFORMATION */}
        <section className="sos-info">

          <h3>When should you use SOS?</h3>

          <p>
            Use this feature when you feel unsafe,
            face an emergency or need immediate assistance.
            Your emergency contacts should be informed through
            a properly connected emergency service.
          </p>

          <p className="sos-note">
            Note: This version is a frontend demonstration.
            Emergency notifications are not yet connected.
            For immediate danger in India, call 112.
          </p>

        </section>

      </main>
    </div>
  );
}

export default EmergencySOS;

