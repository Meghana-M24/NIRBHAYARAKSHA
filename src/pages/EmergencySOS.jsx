import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { listContacts } from '../lib/contacts';
import { triggerSos } from '../lib/sos';
import './EmergencySOS.css';

function EmergencySOS() {
  const navigate = useNavigate();

  const [contacts, setContacts] = useState([]);
  const [contactsError, setContactsError] = useState('');

  const [showConfirmation, setShowConfirmation] = useState(false);
  const [pin, setPin] = useState('');
  const [sosActive, setSosActive] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [sosCompleted, setSosCompleted] = useState(false);
  const [sosResult, setSosResult] = useState('');
  const [sosError, setSosError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    listContacts()
      .then((items) => { if (active) setContacts(items || []); })
      .catch((err) => { if (active) setContactsError(err.message || 'Could not load contacts.'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!sosActive || countdown === 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [sosActive, countdown]);

  useEffect(() => {
    if (!sosActive || countdown !== 0) return;
    let cancelled = false;
    (async () => {
      setSubmitting(true);
      setSosError('');
      try {
        const res = await triggerSos({ pin, message: 'Emergency SOS triggered from NIRBHAYARAKSHA app.' });
        if (cancelled) return;
        setSosResult(res?.message || 'SOS recorded. Notifications are simulated (no real SMS).');
      } catch (err) {
        if (cancelled) return;
        setSosError(err.message || 'Failed to send SOS.');
        setSosResult('');
      } finally {
        if (!cancelled) {
          setSubmitting(false);
          setSosActive(false);
          setSosCompleted(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [sosActive, countdown, pin]);

  function activateSOS() {
    if (!pin || !/^\d{4}$/.test(pin)) {
      setSosError('Enter your 4-digit PIN to activate SOS.');
      return;
    }
    setSosError('');
    setSosResult('');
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
    setSosError('');
    setSosResult('');
  }

  return (
    <div className="sos-page">
      <nav className="sos-navbar">
        <h2>NIRBHAYARAKSHA</h2>
        <button onClick={() => navigate('/dashboard')}>← Dashboard</button>
      </nav>

      <main className="sos-container">
        <div className="sos-heading">
          <span className="sos-tag">YOUR SAFETY MATTERS</span>
          <h1>Emergency Assistance</h1>
          <p className="sos-description">
            If you feel unsafe or need immediate assistance, use Emergency SOS. Notifications are simulated records only (no real SMS/WhatsApp).
          </p>
        </div>

        <div className="sos-action-area">
          <div className="sos-circle">
            <button
              className="sos-main-button"
              onClick={() => { setSosError(''); setShowConfirmation(true); }}
              disabled={sosActive || submitting}
            >
              <strong>SOS</strong>
              <span>EMERGENCY</span>
            </button>
          </div>
          <p className="sos-button-hint">Enter your PIN below, then press SOS to start a 5-second countdown.</p>
          <div style={{ marginTop: '1rem', maxWidth: 260, marginLeft: 'auto', marginRight: 'auto' }}>
            <input
              type="password"
              inputMode="numeric"
              maxLength="4"
              placeholder="4-digit PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              style={{ width: '100%', padding: '0.6rem', textAlign: 'center', letterSpacing: '0.2em' }}
            />
          </div>
        </div>

        {showConfirmation && (
          <div className="sos-alert sos-confirmation">
            <h2>Are you sure?</h2>
            <p>A 5-second countdown will begin. After it ends, an SOS record will be created (simulated notifications to your trusted contacts).</p>
            <div className="sos-actions">
              <button className="sos-confirm-button" onClick={activateSOS}>Yes, Activate SOS</button>
              <button className="sos-cancel-button" onClick={() => setShowConfirmation(false)}>Go Back</button>
            </div>
          </div>
        )}

        {sosActive && (
          <div className="sos-alert sos-countdown">
            <h2>Emergency activation countdown</h2>
            <div className="sos-count-number">{countdown}</div>
            <p>Cancel if this was accidental. {submitting ? 'Sending SOS…' : ''}</p>
            <button className="sos-cancel-button" onClick={cancelSOS} disabled={submitting}>Cancel Emergency</button>
          </div>
        )}

        {sosCompleted && (
          <div className="sos-alert sos-completed">
            <h2>SOS status</h2>
            <p>{sosResult || sosError || 'Completed.'}</p>
            <p className="sos-note">No real SMS/WhatsApp is sent. This creates a backend SOS record only.</p>
            <button className="sos-cancel-button" onClick={cancelSOS}>Reset SOS</button>
          </div>
        )}

        {sosError && !sosActive && !showConfirmation && <p className="sos-button-hint">{sosError}</p>}

        <section className="sos-contacts">
          <div className="sos-section-heading">
            <h2>Emergency Contacts</h2>
            <p>Your trusted people who can support you.</p>
          </div>
          {contactsError && <p className="sos-button-hint">{contactsError}</p>}
          {contacts.length === 0 ? (
            <div className="sos-empty-contacts">
              <h3>No contacts added yet</h3>
              <p>Add trusted people to your safety circle.</p>
              <button onClick={() => navigate('/trusted-contacts')}>+ Add Trusted Contacts</button>
            </div>
          ) : (
            <div className="sos-contact-list">
              {contacts.map((contact) => (
                <div className="sos-contact-card" key={contact._id || contact.id || contact.phone}>
                  <div className="sos-contact-avatar">{(contact.name || '?').charAt(0).toUpperCase()}</div>
                  <div className="sos-contact-details">
                    <h3>{contact.name}</h3>
                    <p>{contact.phone}</p>
                    <span>{contact.relationship}</span>
                  </div>
                  <a className="sos-call-button" href={`tel:${contact.phone}`}>📞 Call</a>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="sos-info">
          <h3>When should you use SOS?</h3>
          <p>Use this when you feel unsafe. For immediate danger in India, call 112. Backend SOS creates a record and simulated notification entries only.</p>
        </section>
      </main>
    </div>
  );
}

export default EmergencySOS;
