import React from 'react';
import { useNavigate } from 'react-router-dom';
import './DiscreetMode.css';

function DiscreetMode() {
  const navigate = useNavigate();

  return (
    <div className="discreet-page">
      <nav className="discreet-nav">
        <h2>My Personal Space</h2>
        <span>Welcome</span>
      </nav>

      <main className="discreet-content">
        <div className="discreet-card">
          <div className="discreet-icon">🌸</div>
          <h1>Welcome Back!</h1>
          <p>
            Take a moment for yourself.
            Everything is looking good today.
          </p>
        </div>

        <div className="discreet-grid">
          <div className="discreet-item">
            <span>📖</span>
            <h3>My Notes</h3>
            <p>Keep your thoughts organized.</p>
          </div>

          <div className="discreet-item">
            <span>🌿</span>
            <h3>Daily Routine</h3>
            <p>Make time for yourself.</p>
          </div>

          <div className="discreet-item">
            <span>☁️</span>
            <h3>My Reminders</h3>
            <p>Stay organized throughout the day.</p>
          </div>
        </div>

        <button
          className="discreet-home-button"
          onClick={() => navigate('/')}
        >
          Go to Home
        </button>
      </main>

      <footer className="discreet-footer">
        Your personal space
      </footer>
    </div>
  );
}

export default DiscreetMode;

