import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { createLocationShare, updateMyLocation } from '../lib/location';
import { getApiOrigin } from '../lib/api';
import './LiveLocation.css';

function LiveLocation() {
  const navigate = useNavigate();
  const [location, setLocation] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copyMessage, setCopyMessage] = useState('');
  const [shareLink, setShareLink] = useState('');

  const getLocation = () => {
    setError('');
    setCopyMessage('');
    setShareLink('');
    if (!navigator.geolocation) {
      setError('Your browser does not support location access.');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        setLocation(coords);
        try {
          await updateMyLocation({ latitude: coords.latitude, longitude: coords.longitude, address: '' });
        } catch {
          // Non-fatal: still show location to user
        }
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        if (err.code === 1) setError('Please allow location permission in your browser.');
        else if (err.code === 2) setError('Location is unavailable. Please try again.');
        else setError('Location request timed out. Please try again.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const getMapLink = () => {
    if (!location) return '';
    return `https://www.google.com/maps?q=${location.latitude},${location.longitude}`;
  };

  const shareLocationWhatsApp = () => {
    if (!location) return;
    const message = `My current location: ${getMapLink()}`;
    const whatsappLink = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappLink, '_blank', 'noopener,noreferrer');
  };

  const copyLocation = async () => {
    if (!location) return;
    try {
      await navigator.clipboard.writeText(getMapLink());
      setCopyMessage('Location link copied successfully!');
    } catch {
      setCopyMessage('Copy failed. Please open Google Maps and copy the link.');
    }
  };

  const handleCreateShareLink = async () => {
    setError('');
    setCopyMessage('');
    try {
      const res = await createLocationShare({});
      const token = res?.token || res?.shareId || res?.id;
      const base = getApiOrigin();
      const link = token ? `${base}/api/location/share/${token}` : (res?.link || '');
      setShareLink(link || 'Share created (no link returned).');
    } catch (err) {
      setError(err.message || 'Could not create share link.');
    }
  };

  return (
    <div className="live-location-page">
      <div className="location-card">
        <div style={{ marginBottom: '1rem' }}>
          <button className="get-location-btn" onClick={() => navigate('/dashboard')}>← Dashboard</button>
        </div>
        <div className="location-icon">📍</div>
        <h1>Live Location</h1>
        <p className="location-subtitle">Find your current location, save it to your account, and share it.</p>

        <button className="get-location-btn" onClick={getLocation} disabled={loading}>
          {loading ? 'Getting Location...' : 'Get My Location'}
        </button>

        {error && <p className="location-error">{error}</p>}

        {location && (
          <div className="location-details">
            <h2>Your Current Location</h2>
            <p><strong>Latitude:</strong> {location.latitude}</p>
            <p><strong>Longitude:</strong> {location.longitude}</p>
            <div className="location-map">
              <iframe
                title="Your current location map"
                src={`https://www.google.com/maps?q=${location.latitude},${location.longitude}&output=embed`}
                width="100%"
                height="300"
                style={{ border: 0 }}
                loading="lazy"
                allowFullScreen
              />
            </div>
            <button className="share-location-btn" onClick={shareLocationWhatsApp}>Share on WhatsApp</button>
            <button className="get-location-btn" onClick={copyLocation}>Copy Maps Link</button>
            <button className="get-location-btn" onClick={handleCreateShareLink}>Create Server Share Link</button>
            {shareLink && <p className="location-note">Share link: {shareLink}</p>}
            {copyMessage && <p className="location-note">{copyMessage}</p>}
            <a className="open-map-link" href={getMapLink()} target="_blank" rel="noreferrer">Open in Google Maps</a>
          </div>
        )}

        <p className="location-note">
          This saves a location snapshot to your account (when available) and can create a server share link. Not continuous tracking.
        </p>
      </div>
    </div>
  );
}

export default LiveLocation;
