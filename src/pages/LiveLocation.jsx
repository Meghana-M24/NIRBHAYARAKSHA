
import { useState } from 'react';
import './LiveLocation.css';

function LiveLocation() {
  const [location, setLocation] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copyMessage, setCopyMessage] = useState('');

  const getLocation = () => {
    setError('');
    setCopyMessage('');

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

    const whatsappLink =
      `https://wa.me/?text=${encodeURIComponent(message)}`;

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

  return (
    <div className="live-location-page">
      <div className="location-card">

        <div className="location-icon">📍</div>

        <h1>Live Location</h1>

        <p className="location-subtitle">
          Find your current location and share it with your trusted people.
        </p>

        <button
          className="get-location-btn"
          onClick={getLocation}
          disabled={loading}
        >
          {loading ? 'Getting Location...' : 'Get My Location'}
        </button>

        {error && (
          <p className="location-error">{error}</p>
        )}

        {location && (
          <div className="location-details">

            <h2>Your Current Location</h2>

            <p>
              <strong>Latitude:</strong> {location.latitude}
            </p>

            <p>
              <strong>Longitude:</strong> {location.longitude}
            </p>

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

            <button
              className="share-location-btn"
              onClick={shareLocation}
            >
              Share on WhatsApp
            </button>

            <button
              className="get-location-btn"
              onClick={copyLocation}
            >
              Copy Location Link
            </button>

            {copyMessage && (
              <p className="location-note">{copyMessage}</p>
            )}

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
          Location sharing works when you have location permission
          and an internet connection. This shares a location snapshot,
          not continuous live tracking.
        </p>

      </div>
    </div>
  );
}

export default LiveLocation;

