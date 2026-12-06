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
import AiAssistant from './pages/AiAssistant';

// Security pages
import PinLogin from './pages/PinLogin';
import DualPinSecurity from './pages/DualPinSecurity';
import DiscreetMode from './pages/DiscreetMode';

import './App.css';

function Home() {
  return (
    <div className="app">

      {/* NAVBAR */}
      <nav className="navbar">
        <Link to="/" className="brand">
          <span className="brand-icon">♡</span>
          NIRBHAYARAKSHA
        </Link>

        <div className="nav-links">
          <a href="#features">Features</a>
          <a href="#how-it-works">How It Works</a>
          <a href="#about">About</a>
        </div>

        <div className="nav-actions">
          <Link to="/login" className="login-btn">Login</Link>
          <Link to="/signup" className="signup-btn">Get Started</Link>
        </div>
      </nav>

      {/* HERO SECTION */}
      <section className="hero">

        <div className="hero-content">
          <span className="eyebrow">
            WOMEN'S SAFETY PLATFORM
          </span>

          <h1>
            Your Safety,
            <br />
            <span>Our Priority.</span>
          </h1>

          <p>
            A smart women's safety platform designed to help
            you feel safer, stronger and more confident.
            Stay connected with the people who care about you.
          </p>

          <div className="hero-actions">
            <Link to="/signup" className="primary-btn">
              Get Started →
            </Link>

            <a href="#features" className="text-btn">
              Explore Features
            </a>
          </div>

          <div className="hero-note">
            ♡ Your safety matters. Your freedom matters.
          </div>
        </div>

        {/* CSS WOMAN ILLUSTRATION */}
        <div className="hero-visual">

          <div className="visual-circle circle-one"></div>
          <div className="visual-circle circle-two"></div>

          <div className="woman-illustration">

            <div className="woman-hair"></div>

            <div className="woman-head">
              <div className="woman-face">
                <span className="woman-eye eye-left"></span>
                <span className="woman-eye eye-right"></span>
                <span className="woman-smile"></span>
              </div>
            </div>

            <div className="woman-neck"></div>

            <div className="woman-body">
              <div className="woman-dress"></div>
            </div>

          </div>

          {/* FLOATING GLASS CARD */}
          <div className="floating-glass-card">
            <div className="glass-icon">♡</div>
            <div>
              <strong>Your Safety Matters</strong>
              <small>Stay safe and confident</small>
            </div>
          </div>

          <div className="floating-dot dot-one"></div>
          <div className="floating-dot dot-two"></div>
          <div className="floating-star">✦</div>

        </div>
      </section>

      {/* FEATURES */}
      <section className="features-section" id="features">

        <div className="section-heading">
          <span className="eyebrow">WHAT WE OFFER</span>
          <h2>Your Safety Toolkit</h2>
          <p>
            Helpful features designed to support you whenever
            you need them.
          </p>
        </div>

        <div className="feature-grid">

          <Link to="/emergency-sos" className="feature-card">
            <div className="feature-icon">🆘</div>
            <h3>Emergency SOS</h3>
            <p>Quick access to your emergency safety feature.</p>
            <span className="feature-arrow">Explore →</span>
          </Link>

          <Link to="/live-location" className="feature-card">
            <div className="feature-icon">📍</div>
            <h3>Live Location</h3>
            <p>Keep trusted people informed about your location.</p>
            <span className="feature-arrow">Explore →</span>
          </Link>

          <Link to="/trusted-contacts" className="feature-card">
            <div className="feature-icon">👥</div>
            <h3>Trusted Contacts</h3>
            <p>Keep your important contacts easily accessible.</p>
            <span className="feature-arrow">Explore →</span>
          </Link>

          <Link to="/safety-timer" className="feature-card">
            <div className="feature-icon">⏰</div>
            <h3>Safety Timer</h3>
            <p>Set a timer for your personal safety check-in.</p>
            <span className="feature-arrow">Explore →</span>
          </Link>

          <Link to="/fake-call" className="feature-card">
            <div className="feature-icon">📞</div>
            <h3>Fake Call</h3>
            <p>Open a simulated incoming call screen.</p>
            <span className="feature-arrow">Explore →</span>
          </Link>

          <Link to="/safety-resources" className="feature-card">
            <div className="feature-icon">💗</div>
            <h3>Safety Resources</h3>
            <p>Explore useful safety information and resources.</p>
            <span className="feature-arrow">Explore →</span>
          </Link>

        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="how-section" id="how-it-works">

        <div className="section-heading">
          <span className="eyebrow">SIMPLE AND SUPPORTIVE</span>
          <h2>How It Works</h2>
          <p>Getting started with your safety companion is simple.</p>
        </div>

        <div className="steps-grid">

          <div className="step-card">
            <span>01</span>
            <h3>Create Your Account</h3>
            <p>Sign up and create your personal profile.</p>
          </div>

          <div className="step-card">
            <span>02</span>
            <h3>Set Up Your Safety</h3>
            <p>Add trusted contacts and configure your safety features.</p>
          </div>

          <div className="step-card">
            <span>03</span>
            <h3>Stay Prepared</h3>
            <p>Explore the available tools and use them when needed.</p>
          </div>

        </div>
      </section>

      {/* ABOUT */}
      <section className="about-section" id="about">

        <div>
          <span className="eyebrow">ABOUT NIRBHAYARAKSHA</span>

          <h2>
            Feel confident.
            <br />
            Move freely.
          </h2>

          <p>
            NIRBHAYARAKSHA is a women's safety platform created
            to make safety tools easier to access. Our goal is
            to encourage confidence, awareness and preparedness.
          </p>

          <Link to="/signup" className="primary-btn">
            Join Us →
          </Link>
        </div>

        <div className="about-art">♡</div>

      </section>

      {/* FOOTER */}
      <footer className="footer">
        <p>© 2026 NIRBHAYARAKSHA. All rights reserved.</p>
        <span>Feel safe. Stay strong. 💗</span>
      </footer>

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
      <Route path="/trusted-contacts" element={<TrustedContacts />} />
      <Route path="/emergency-sos" element={<EmergencySOS />} />
      <Route path="/safety-timer" element={<SafetyTimer />} />
      <Route path="/safety-resources" element={<SafetyResources />} />
      <Route path="/fake-call" element={<FakeCall />} />
      <Route path="/voice-sos" element={<VoiceSOS />} />
      <Route path="/live-location" element={<LiveLocation />} />
      <Route path="/safe-route" element={<SafeRoute />} />
      <Route
        path="/community-safety-alerts"
        element={<CommunitySafetyAlerts />}
      />
      <Route path="/ai-assistant" element={<AiAssistant />} />

      {/* PIN security */}
      <Route path="/pin-login" element={<PinLogin />} />
      <Route
        path="/dual-pin-security"
        element={<DualPinSecurity />}
      />
      <Route path="/discreet-mode" element={<DiscreetMode />} />
    </Routes>
  );
}

export default App;

