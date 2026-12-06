import { useState } from 'react';
import './SafeRoute.css';

function SafeRoute() {
  const [start, setStart] = useState('');
  const [destination, setDestination] = useState('');
  const [currentLocation, setCurrentLocation] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const getCurrentLocation = () => {
    setError('');

    if (!navigator.geolocation) {
      setError('Your browser does not support location access.');
      return;
    }

    setLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        setStart(`${latitude}, ${longitude}`);
        setCurrentLocation(true);
        setLoading(false);
      },
      () => {
        setError('Unable to get your current location. Please allow location permission.');
        setLoading(false);
      }
    );
  };

  const findRoute = () => {
    setError('');

    if (!start.trim() || !destination.trim()) {
      setError('Please enter both starting point and destination.');
      return;
    }

    const mapUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(start)}&destination=${encodeURIComponent(destination)}&travelmode=walking`;

    window.open(mapUrl, '_blank');
  };

  return (
    <div className="safe-route-page">
      <div className="safe-route-card">

        <div className="route-icon">🗺️</div>

        <h1>Safe Route Suggestions</h1>

        <p className="route-subtitle">
          Plan your journey and explore directions to your destination.
        </p>

        <div className="route-form">

          <label>Starting Location</label>

          <input
            type="text"
            placeholder="Enter starting location"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              setCurrentLocation(false);
            }}
          />

          <button
            className="current-location-btn"
            onClick={getCurrentLocation}
            disabled={loading}
          >
            {loading ? 'Getting Location...' : '📍 Use My Current Location'}
          </button>

          {currentLocation && (
            <p className="route-success">
              Current location detected successfully!
            </p>
          )}

          <label>Destination</label>

          <input
            type="text"
            placeholder="Enter your destination"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          />

          {error && (
            <p className="route-error">{error}</p>
          )}

          <button
            className="find-route-btn"
            onClick={findRoute}
          >
            Find Route →
          </button>

        </div>

        <div className="route-info">
          <h3>Travel Safety Tips</h3>

          <ul>
            <li>Prefer well-lit and familiar roads.</li>
            <li>Share your journey with trusted contacts.</li>
            <li>Keep your phone charged.</li>
            <li>Stay aware of your surroundings.</li>
            <li>Use official navigation and follow road signs.</li>
          </ul>
        </div>

        <p className="route-note">
          Directions are provided by Google Maps. This feature
          does not currently verify whether a route is safe.
        </p>

      </div>
    </div>
  );
}

export default SafeRoute;

