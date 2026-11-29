import { apiRequest } from './api';

export async function setupPin({ password, pin, duressPin }) {
  const data = await apiRequest('/pin/setup', {
    method: 'POST',
    body: { password, pin, duressPin },
  });

  return data?.data ?? data;
}

export async function verifyPin(pin) {
  const data = await apiRequest('/pin/verify', {
    method: 'POST',
    body: { pin },
  });

  return data?.data ?? data;
}

export async function changePin({ password, pin, duressPin }) {
  const data = await apiRequest('/pin', {
    method: 'PATCH',
    body: { password, pin, duressPin },
  });

  return data?.data ?? data;
}
