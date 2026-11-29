import { useState } from 'react';

import {
  createLocationShare,
  updateMyLocation,
} from '../lib/location';
import './LiveLocation.css';

function LiveLocation() {
  const [location, setLocation] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copyMessage, setCopyMessage] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const getLocation = () => {
    setError('');
    setCopyMessage('');
    setShareUrl('');

    if (!navigator.geolocation) {
      setError('Your browser does not support location access.');
      return;
    }

    setLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
        setLoading(false);
      },
      (err) => {
        setLoading(false);

        if (err.code === 1) {
          setError('Please allow location permission in your browser.');
        } else if (err.code === 2) {
          setError('Location is unavailable. Please try again.');
        } else {
          setError('Location request timed out. Please try again.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  const getMapLink = () => {
    if (!location) return '';
    return `https://www.google.com/maps?q=${location.latitude},${location.longitude}`;
  };

  const shareLocation = () => {
    if (!location) return;
    const message = `My current location: ${getMapLink()}`;
    const whatsappLink = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.location.href = whatsappLink;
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

  async function saveToServer() {
    if (!location) return;
    setSaving(true);
    setError('');
    try {
      await updateMyLocation({
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
      });
      setCopyMessage('Location saved to your account.');
    } catch (err) {
      setError(err.message || 'Unable to save location to the server.');
    } finally {
      setSaving(false);
    }
  }

  async function createShareLink() {
    if (!location) return;
    setSaving(true);
    setError('');
    try {
      await updateMyLocation({
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
      });
      const share = await createLocationShare({ expiresInMinutes: 60 });
      if (share?.fullUrl) {
        setShareUrl(share.fullUrl);
        setCopyMessage('Share link created (expires in 60 minutes).');
      }
    } catch (err) {
      setError(err.message || 'Unable to create a share link.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="live-location-page">
      <div className="location-card">
        <div className="location-icon">📍</div>
        <h1>Live Location</h1>
        <p className="location-subtitle">
          Find your current location, save it to your account, or create a temporary share link.
        </p>

        <button
          className="get-location-btn"
          onClick={getLocation}
          disabled={loading}
        >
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

            <button className="share-location-btn" onClick={shareLocation}>
              Share on WhatsApp
            </button>

            <button className="get-location-btn" onClick={copyLocation}>
              Copy Map Link
            </button>

            <button className="get-location-btn" onClick={saveToServer} disabled={saving}>
              {saving ? 'Saving…' : 'Save to account'}
            </button>

            <button className="get-location-btn" onClick={createShareLink} disabled={saving}>
              {saving ? 'Working…' : 'Create 60-min share link'}
            </button>

            {shareUrl && (
              <p className="location-note">
                Share link: <a href={shareUrl} target="_blank" rel="noreferrer">{shareUrl}</a>
              </p>
            )}

            {copyMessage && <p className="location-note">{copyMessage}</p>}

            <a
              className="open-map-link"
              href={getMapLink()}
              target="_blank"
              rel="noreferrer"
            >
              Open in Google Maps
            </a>
          </div>
        )}

        <p className="location-note">
          Share links require a saved location on the server and expire automatically. This page does not provide continuous background tracking.
        </p>
      </div>
    </div>
  );
}

export default LiveLocation;
