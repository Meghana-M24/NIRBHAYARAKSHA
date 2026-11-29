import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { getCurrentUser, logout, updateProfile } from '../lib/auth';
import './Profile.css';

function Profile() {
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    emergencyInfo: '',
  });

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    getCurrentUser()
      .then((user) => {
        if (!active) return;

        if (!user) {
          navigate('/login');
          return;
        }

        setProfile({
          name: user.name || '',
          email: user.email || '',
          phone: user.phone || '',
          address: user.address || '',
          emergencyInfo: user.emergencyInfo || '',
        });
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;

        if (err.status === 401) {
          logout();
          navigate('/login');
          return;
        }

        setError('Could not load your profile. Please try again later.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  function handleChange(e) {
    setProfile({
      ...profile,
      [e.target.name]: e.target.value,
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage('');
    setError('');

    try {
      const user = await updateProfile({
        name: profile.name,
        phone: profile.phone,
        address: profile.address,
        emergencyInfo: profile.emergencyInfo,
      });

      setProfile((current) => ({
        ...current,
        name: user.name || '',
        phone: user.phone || '',
        address: user.address || '',
        emergencyInfo: user.emergencyInfo || '',
      }));
      setMessage('Profile updated successfully! 💜');
    } catch (err) {
      setError(err.message || 'Unable to update your profile.');
    }
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="profile-page">

      <nav className="profile-navbar">
        <Link to="/dashboard" className="profile-logo">
          ♡ NIRBHAYARAKSHA
        </Link>

        <Link to="/dashboard" className="back-dashboard">
          ← Dashboard
        </Link>
      </nav>

      <main className="profile-container">

        <div className="profile-heading">
          <span>YOUR ACCOUNT</span>
          <h1>My Profile</h1>
          <p>Manage your personal information and account details.</p>
        </div>

        <section className="profile-card">

          <div className="profile-avatar">
            👤
          </div>

          <h2>{profile.name || 'Your Name'}</h2>
          <p>{profile.email}</p>

          <form onSubmit={handleSubmit} className="profile-form">

            <div className="profile-field">
              <label>Full Name</label>
              <input
                type="text"
                name="name"
                value={profile.name}
                onChange={handleChange}
                placeholder="Enter your full name"
                required
              />
            </div>

            <div className="profile-field">
              <label>Email Address</label>
              <input
                type="email"
                name="email"
                value={profile.email}
                readOnly
              />
            </div>

            <div className="profile-field">
              <label>Phone Number</label>
              <input
                type="tel"
                name="phone"
                value={profile.phone}
                onChange={handleChange}
                placeholder="Enter your phone number"
              />
            </div>

            <div className="profile-field">
              <label>Address</label>
              <textarea
                name="address"
                value={profile.address}
                onChange={handleChange}
                placeholder="Enter your address"
                rows="3"
              />
            </div>

            <div className="profile-field">
              <label>Emergency Information</label>
              <textarea
                name="emergencyInfo"
                value={profile.emergencyInfo}
                onChange={handleChange}
                placeholder="Optional information that may help in an emergency"
                rows="3"
              />
            </div>

            <button type="submit" className="save-profile" disabled={loading}>
              {loading ? 'Loading…' : 'Save Changes'}
            </button>

            {error && <p className="profile-message">{error}</p>}
            {message && (
              <p className="profile-message">{message}</p>
            )}

          </form>

          <button
            type="button"
            className="logout-button"
            onClick={handleLogout}
          >
            Logout
          </button>

        </section>

      </main>

      <footer className="profile-footer">
        © 2026 NIRBHAYARAKSHA · Your Safety, Our Priority.
      </footer>

    </div>
  );
}

export default Profile;

