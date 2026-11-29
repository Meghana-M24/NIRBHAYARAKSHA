import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { getCurrentUser, logout } from '../lib/auth';
import './Dashboard.css';

function Dashboard() {
  const navigate = useNavigate();

  const [userName, setUserName] = useState('User');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;

    getCurrentUser()
      .then((user) => {
        if (!active) return;

        if (!user) {
          navigate('/login');
          return;
        }

        setUserName(user.name || 'User');
      })
      .catch((error) => {
        if (!active) return;

        if (error.status === 401) {
          logout();
          navigate('/login');
          return;
        }

        setLoadError('Could not load your profile. Please try again later.');
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  const features = [
    {
      icon: '📍',
      title: 'Live Location',
      description: 'Share your real-time location with trusted people.',
      color: 'lavender',
      action: 'Share Location',
      onClick: () => navigate('/live-location'),
    },
    {
      icon: '🗺️',
      title: 'Safe Route Suggestions',
      description: 'Plan your journey and explore directions to your destination.',
      color: 'blue',
      action: 'Find Safe Route',
      onClick: () => navigate('/safe-route'),
    },
    {
      icon: '👥',
      title: 'Trusted Contacts',
      description: 'Manage the people who can help you in an emergency.',
      color: 'pink',
      action: 'Manage Contacts',
      onClick: () => navigate('/trusted-contacts'),
    },
    {
      icon: '⏱️',
      title: 'Safety Timer',
      description: 'Set a timer and let your contacts know when to expect you.',
      color: 'peach',
      action: 'Start Timer',
      onClick: () => navigate('/safety-timer'),
    },
    {
      icon: '🛡️',
      title: 'Safety Resources',
      description: 'Access important safety information and resources.',
      color: 'blue',
      action: 'Explore',
      onClick: () => navigate('/safety-resources'),
    },
    {
      icon: '📞',
      title: 'Fake Call',
      description: 'Simulate an incoming call when you need an excuse to leave.',
      color: 'lavender',
      action: 'Try Fake Call',
      onClick: () => navigate('/fake-call'),
    },
    {
      icon: '🎙️',
      title: 'Voice-Activated SOS',
      description: 'Use your voice to begin the emergency SOS process.',
      color: 'pink',
      action: 'Try Voice SOS',
      onClick: () => navigate('/voice-sos'),
    },
    {
      icon: '🤖',
      title: 'AI Safety Assistant',
      description: 'Ask general safety questions and get guidance (not for emergencies).',
      color: 'blue',
      action: 'Open Assistant',
      onClick: () => navigate('/ai-assistant'),
    },
    {
      icon: '🚨',
      title: 'Community Safety Alerts',
      description: 'Report safety concerns and view community reports.',
      color: 'peach',
      action: 'View Community Alerts',
      onClick: () => navigate('/community-safety-alerts'),
    },
    {
      icon: '🔐',
      title: 'Dual PIN Security',
      description: 'Set up a normal PIN and a discreet duress PIN.',
      color: 'lavender',
      action: 'Configure PINs',
      onClick: () => navigate('/dual-pin-security'),
    },
  ];

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="dashboard">

      <nav className="dashboard-nav">

        <div className="dashboard-logo">
          <span className="logo-icon">✦</span>
          NIRBHAYARAKSHA
        </div>

        <div className="dashboard-nav-links">
          <a href="#home">Home</a>
          <a href="#features">Safety Features</a>
          <a href="#activity">Activity</a>
        </div>

        <button
          className="profile-button"
          onClick={() => navigate('/profile')}
        >
          👤 My Profile
        </button>

      </nav>

      <main className="dashboard-content" id="home">

        <section className="welcome-section">

          <div>
            <p className="welcome-label">
              YOUR PERSONAL SAFETY SPACE
            </p>

            {loadError && (
              <p className="welcome-description">{loadError}</p>
            )}

            <h1>
              Welcome back, {userName}! 💜
            </h1>

            <p className="welcome-description">
              Your safety matters. Stay connected, stay aware,
              and move with confidence.
            </p>
          </div>

          <div className="welcome-illustration">
            <span>🛡️</span>
            <p>Your safety, our priority.</p>
          </div>

        </section>

        <section className="emergency-section">

          <div className="emergency-text">
            <p className="emergency-label">NEED HELP?</p>

            <h2>We're here for you.</h2>

            <p>
              In an emergency, use the SOS feature to initiate
              your emergency assistance workflow.
            </p>
          </div>

          <button
            className="sos-button"
            onClick={() => navigate('/emergency-sos')}
          >
            <span>🆘</span>
            Emergency SOS
          </button>

        </section>

        <section className="features-section" id="features">

          <div className="section-heading">
            <div>
              <p className="welcome-label">STAY PREPARED</p>
              <h2>Your Safety Tools</h2>
            </div>

            <p>Everything you need, in one place.</p>
          </div>

          <div className="feature-grid">

            {features.map((feature, index) => (
              <div className="feature-card" key={index}>

                <div className={`feature-icon ${feature.color}`}>
                  {feature.icon}
                </div>

                <h3>{feature.title}</h3>

                <p>{feature.description}</p>

                <button
                  className="feature-action"
                  onClick={feature.onClick}
                >
                  {feature.action} →
                </button>

              </div>
            ))}

          </div>
        </section>

        <section className="safety-reminder" id="activity">

          <div className="reminder-icon">💜</div>

          <div>
            <h3>A little reminder</h3>

            <p>
              You deserve to feel safe, confident and independent
              wherever you go.
            </p>
          </div>

        </section>

        <div className="dashboard-logout">
          <button onClick={handleLogout}>
            Logout
          </button>
        </div>

      </main>

      <footer className="dashboard-footer">
        <p>
          © 2026 NIRBHAYARAKSHA. Your Safety, Our Priority.
        </p>
      </footer>

    </div>
  );
}

export default Dashboard;

