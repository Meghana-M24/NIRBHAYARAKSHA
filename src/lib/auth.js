import {
  apiRequest,
  clearLegacyAuthStorage,
  getToken,
  setToken,
} from './api';

export async function register({ name, email, password }) {
  const data = await apiRequest('/auth/register', {
    method: 'POST',
    body: { name, email, password },
    auth: false,
  });

  clearLegacyAuthStorage();
  return data?.data?.user ?? data?.data;
}

export async function login({ email, password }) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  });

  const token = data?.data?.token;

  if (token) {
    setToken(token);
    clearLegacyAuthStorage();
  }

  return data?.data?.user ?? data?.data;
}

export async function getCurrentUser() {
  if (!getToken()) {
    return null;
  }

  const data = await apiRequest('/auth/me');
  return data?.data?.user ?? data?.data;
}

export async function updateProfile(updates) {
  const data = await apiRequest('/auth/me', {
    method: 'PATCH',
    body: updates,
  });

  return data?.data?.user ?? data?.data;
}

export function logout() {
  setToken(null);
  clearLegacyAuthStorage();
}
