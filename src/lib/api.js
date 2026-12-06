const DEFAULT_API_BASE_URL = 'http://localhost:5000/api';
const TOKEN_KEY = 'nirbhayaraksha_token';

function getBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL;

  if (import.meta.env.PROD && !configured) {
    throw new Error(
      'API configuration error: VITE_API_BASE_URL is not set for this build.'
    );
  }

  return (configured || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
}

export function getApiOrigin() {
  return getBaseUrl().replace(/\/api$/, '');
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function clearLegacyAuthStorage() {
  localStorage.removeItem('users');
  localStorage.removeItem('loggedInUser');
}

export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    auth = true,
    headers = {},
  } = options;

  const token = getToken();
  const baseUrl = getBaseUrl();
  const requestHeaders = {
    'Content-Type': 'application/json',
    ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  let response;

  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch (error) {
    const networkError = new Error(
      'Cannot reach the server. Check that the API is running.'
    );
    networkError.cause = error;
    throw networkError;
  }

  let data = null;

  try {
    data = await response.json();
  } catch {
    // Response had no JSON body; keep the generic error message.
  }

  if (!response.ok) {
    const error = new Error(
      data?.message || `Request failed with status ${response.status}`
    );
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}
