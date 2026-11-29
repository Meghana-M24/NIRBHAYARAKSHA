import { Routes, Route, Link } from 'react-router-dom';

import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import TrustedContacts from './pages/TrustedContacts';
import EmergencySOS from './pages/EmergencySOS';
import SafetyTimer from './pages/SafetyTimer';
import SafetyResources from './pages/SafetyResources';
import FakeCall from './pages/FakeCall';
import VoiceSOS from './pages/VoiceSOS';
import LiveLocation from './pages/LiveLocation';
import SafeRoute from './pages/SafeRoute';
import CommunitySafetyAlerts from './pages/CommunitySafetyAlerts';

import './App.css';

function Home() {
  return (
    <div className="home-page">
      <nav className="navbar">
        <h2>💗 NIRBHAYARAKSHA</h2>

        <div>
          <Link to="/login">Login</Link>
          <Link to="/signup">Sign Up</Link>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-content">
          <h1>Your Safety, Our Priority</h1>

          <p>
            A smart women's safety platform designed to help
            you feel safer, stronger and more confident.
          </p>

          <Link to="/signup" className="hero-button">
            Get Started
          </Link>
        </div>
      </section>

      <section className="home-features">
        <h2>Our Safety Features</h2>

        <div className="feature-grid">
          <div className="home-feature-card">
            🆘 Emergency SOS
          </div>

          <div className="home-feature-card">
            📍 Live Location
          </div>

          <div className="home-feature-card">
            👥 Trusted Contacts
          </div>

          <div className="home-feature-card">
            ⏰ Safety Timer
          </div>
        </div>
      </section>
    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/profile" element={<Profile />} />
      <Route
        path="/trusted-contacts"
        element={<TrustedContacts />}
      />
      <Route
        path="/emergency-sos"
        element={<EmergencySOS />}
      />
      <Route
        path="/safety-timer"
        element={<SafetyTimer />}
      />
      <Route
        path="/safety-resources"
        element={<SafetyResources />}
      />
      <Route path="/fake-call" element={<FakeCall />} />
      <Route path="/voice-sos" element={<VoiceSOS />} />
      <Route
        path="/live-location"
        element={<LiveLocation />}
      />
      <Route path="/safe-route" element={<SafeRoute />} />
      <Route
        path="/community-safety-alerts"
        element={<CommunitySafetyAlerts />}
      />
    </Routes>
  );
}

export default App;

