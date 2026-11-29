import { useState, useEffect } from 'react';
import './CommunitySafetyAlerts.css';

function CommunitySafetyAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [category, setCategory] = useState('Suspicious Activity');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState('Medium');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const savedAlerts = JSON.parse(
      localStorage.getItem('communityAlerts') || '[]'
    );
    setAlerts(savedAlerts);
  }, []);

  const submitAlert = (e) => {
    e.preventDefault();

    if (!location.trim() || !description.trim()) {
      setMessage('Please fill in all the details.');
      return;
    }

    const newAlert = {
      id: Date.now(),
      category,
      location: location.trim(),
      description: description.trim(),
      severity,
      date: new Date().toLocaleString()
    };

    const updatedAlerts = [newAlert, ...alerts];

    setAlerts(updatedAlerts);
    localStorage.setItem(
      'communityAlerts',
      JSON.stringify(updatedAlerts)
    );

    setLocation('');
    setDescription('');
    setCategory('Suspicious Activity');
    setSeverity('Medium');
    setMessage('Your community report has been added!');

  };

  return (
    <div className="community-page">
      <header className="community-header">
        <h1>Community Safety Alerts</h1>
        <p>
          Share safety concerns and stay informed about
          reports in your community.
        </p>
      </header>

      <section className="alert-form-card">
        <h2>Report a Safety Concern</h2>

        <form onSubmit={submitAlert}>
          <label>Alert Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option>Suspicious Activity</option>
            <option>Harassment</option>
            <option>Unsafe Area</option>
            <option>Street Lighting Issue</option>
            <option>Other</option>
          </select>

          <label>Location</label>
          <input
            type="text"
            placeholder="Enter area or location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />

          <label>Severity</label>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>

          <label>Description</label>
          <textarea
            placeholder="Describe the safety concern..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows="4"
          />

          <button type="submit">Submit Report</button>

          {message && <p className="community-message">{message}</p>}
        </form>
      </section>

      <section className="community-alert-list">
        <h2>Community Reports</h2>

        {alerts.length === 0 ? (
          <div className="no-alerts">
            <span>🛡️</span>
            <h3>No reports yet</h3>
            <p>
              Community reports will appear here when submitted.
            </p>
          </div>
        ) : (
          alerts.map((alert) => (
            <article className="community-alert-card" key={alert.id}>
              <div className="alert-card-top">
                <h3>{alert.category}</h3>
                <span className={`severity ${alert.severity.toLowerCase()}`}>
                  {alert.severity}
                </span>
              </div>

              <p><strong>📍 Location:</strong> {alert.location}</p>
              <p>{alert.description}</p>
              <small>{alert.date}</small>
            </article>
          ))
        )}
      </section>

      <div className="community-disclaimer">
        <strong>Important:</strong> These are user-submitted demo reports
        stored on this device. They are not verified or shared with
        other users. For immediate danger in India, call 112.
      </div>
    </div>
  );
}

export default CommunitySafetyAlerts;

