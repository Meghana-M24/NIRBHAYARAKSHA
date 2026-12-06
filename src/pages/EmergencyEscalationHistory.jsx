import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './EmergencyEscalationHistory.css';

function EmergencyEscalationHistory() {
  const navigate = useNavigate();

  const [history, setHistory] = useState([]);

  useEffect(() => {
    try {
      const savedHistory = JSON.parse(
        localStorage.getItem('emergencyEscalationHistory') || '[]'
      );

      setHistory(Array.isArray(savedHistory) ? savedHistory : []);
    } catch {
      setHistory([]);
    }
  }, []);

  const formatDate = (date) => {
    return new Date(date).toLocaleString();
  };

  const clearHistory = () => {
    const confirmClear = window.confirm(
      'Are you sure you want to clear your emergency history?'
    );

    if (confirmClear) {
      localStorage.removeItem('emergencyEscalationHistory');
      setHistory([]);
    }
  };

  return (
    <div className="escalation-history-page">

      <div className="escalation-history-container">

        <button
          className="history-back-button"
          onClick={() => navigate('/dashboard')}
        >
          ← Back to Dashboard
        </button>

        <div className="history-heading">
          <span>🚨</span>
          <h1>Emergency Escalation History</h1>
          <p>View your previously prepared emergency alerts.</p>
        </div>

        <div className="history-count">
          <h2>{history.length}</h2>
          <p>Total Emergency Records</p>
        </div>

        {history.length === 0 ? (
          <div className="history-empty">
            <span>📭</span>
            <h2>No Emergency Records Yet</h2>
            <p>
              Emergency records will appear here when
              the Duress PIN is entered.
            </p>
          </div>
        ) : (
          <>
            {history.map((record) => (
              <div className="history-card" key={record.id}>

                <div className="history-card-header">
                  <h2>🚨 Duress PIN Alert</h2>
                  <span className="history-status">
                    {record.status || 'PREPARED'}
                  </span>
                </div>

                <p className="history-date">
                  <strong>Triggered:</strong>{' '}
                  {formatDate(record.triggeredAt)}
                </p>

                <p className="history-message">
                  {record.message}
                </p>

                <div className="history-delivery">
                  <p>
                    <strong>SMS:</strong>{' '}
                    {record.channels?.sms || 'PENDING'}
                  </p>

                  <p>
                    <strong>WhatsApp:</strong>{' '}
                    {record.channels?.whatsapp || 'PENDING'}
                  </p>
                </div>

                <h3>
                  Trusted Contacts ({record.contacts?.length || 0})
                </h3>

                {record.contacts?.length > 0 ? (
                  record.contacts.map((contact, index) => (
                    <div
                      className="history-contact"
                      key={`${record.id}-${index}`}
                    >
                      <p><strong>Name:</strong> {contact.name}</p>
                      <p><strong>Phone:</strong> {contact.phone}</p>
                      <p>
                        <strong>Relationship:</strong>{' '}
                        {contact.relationship}
                      </p>
                    </div>
                  ))
                ) : (
                  <p>No trusted contacts were saved for this alert.</p>
                )}

                <p className="history-note">
                  Notification delivery requires backend integration.
                </p>

              </div>
            ))}

            <button
              className="clear-history-button"
              onClick={clearHistory}
            >
              Clear Emergency History
            </button>
          </>
        )}

      </div>
    </div>
  );
}

export default EmergencyEscalationHistory;

