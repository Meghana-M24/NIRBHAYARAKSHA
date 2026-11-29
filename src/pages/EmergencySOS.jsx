import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { listContacts } from '../lib/contacts';
import { triggerSos } from '../lib/sos';
import './EmergencySOS.css';

function EmergencySOS() {
  const navigate = useNavigate();

  const [showConfirmation, setShowConfirmation] = useState(false);
  const [sosActive, setSosActive] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [sosCompleted, setSosCompleted] = useState(false);
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [contacts, setContacts] = useState([]);

  useEffect(() => {
    let active = true;

    listContacts()
      .then((items) => {
        if (active) setContacts(items);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load contacts.');
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!sosActive || countdown <= 0) return undefined;

    const timer = setTimeout(async () => {
      if (countdown === 1) {
        setSosActive(false);
        setSubmitting(true);
        setError('');

        try {
          const data = await triggerSos({ pin, message: message.trim() });
          setResult(data);
          setSosCompleted(true);
        } catch (err) {
          setError(err.message || 'Unable to trigger SOS. Please try again.');
        } finally {
          setSubmitting(false);
          setPin('');
          setMessage('');
        }

        return;
      }

      setCountdown((value) => value - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [sosActive, countdown, pin, message]);

  function activateSOS() {
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter your 4-digit PIN to confirm the SOS.');
      return;
    }

    setError('');
    setResult(null);
    setShowConfirmation(false);
    setSosCompleted(false);
    setCountdown(5);
    setSosActive(true);
  }

  function cancelSOS() {
    setShowConfirmation(false);
    setSosActive(false);
    setSosCompleted(false);
    setCountdown(5);
    setResult(null);
    setError('');
    setPin('');
    setMessage('');
  }

  return (
    <div className="sos-page">

      <nav className="sos-navbar">
        <h2>NIRBHAYARAKSHA</h2>

        <button onClick={() => navigate('/dashboard')}>
          ← Dashboard
        </button>
      </nav>

      <main className="sos-container">

        <div className="sos-heading">
          <span className="sos-tag">YOUR SAFETY MATTERS</span>

          <h1>Emergency Assistance</h1>

          <p className="sos-description">
            If you feel unsafe or need immediate assistance,
            use the emergency SOS feature.
          </p>
        </div>

        <div className="sos-action-area">

          <div className="sos-circle">
            <button
              className="sos-main-button"
              onClick={() => setShowConfirmation(true)}
              disabled={sosActive || sosCompleted || submitting}
            >
              <strong>SOS</strong>
              <span>EMERGENCY</span>
            </button>
          </div>

          <p className="sos-button-hint">
            Press the button to request emergency assistance
          </p>

        </div>

        {showConfirmation && (
          <div className="sos-alert sos-confirmation">

            <h2>Are you sure?</h2>

            <p>
              Confirm with your 4-digit PIN. A 5-second countdown
              will begin, then the SOS event will be recorded.
            </p>

            <input
              type="password"
              inputMode="numeric"
              maxLength="4"
              placeholder="Enter your PIN"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, ''));
                setError('');
              }}
              required
            />

            <textarea
              maxLength="500"
              rows="2"
              placeholder="Optional message for your contacts"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />

            <div className="sos-actions">
              <button
                className="sos-confirm-button"
                onClick={activateSOS}
                disabled={!/^\d{4}$/.test(pin)}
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

        {submitting && (
          <div className="sos-alert">
            <p>Recording the SOS event…</p>
          </div>
        )}

        {error && (
          <div className="sos-alert">
            <p>{error}</p>
          </div>
        )}

        {sosCompleted && result && (
          <div className="sos-alert sos-completed">

            <h2>SOS recorded</h2>

            <p>
              Event status: {result.event?.status}. Contacts notified:{' '}
              {result.event?.contactCount ?? 0}.
            </p>

            <p className="sos-note">
              Notifications are simulated records only. No real SMS or
              WhatsApp message was sent. Simulated records created:{' '}
              {result.notifications?.count ?? 0}.
            </p>

            <button
              className="sos-cancel-button"
              onClick={cancelSOS}
            >
              Reset SOS
            </button>

          </div>
        )}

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

              {contacts.map((contact) => (

                <div className="sos-contact-card" key={contact._id}>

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

        <section className="sos-info">

          <h3>When should you use SOS?</h3>

          <p>
            Use this feature when you feel unsafe,
            face an emergency or need immediate assistance.
            Your emergency contacts should be informed through
            a properly connected emergency service.
          </p>

          <p className="sos-note">
            Note: SOS events and notifications are stored as simulated
            records only. No real SMS is sent. For immediate danger in
            India, call 112.
          </p>

        </section>

      </main>
    </div>
  );
}

export default EmergencySOS;
