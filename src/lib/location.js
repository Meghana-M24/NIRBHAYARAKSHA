import { apiRequest, getApiOrigin } from './api';

export async function getMyLocation() {
  const data = await apiRequest('/location');
  return data?.data?.location ?? null;
}

export async function updateMyLocation({ latitude, longitude, accuracy }) {
  const data = await apiRequest('/location', {
    method: 'PUT',
    body: { latitude, longitude, accuracy },
  });

  return data?.data?.location;
}

export async function deleteMyLocation() {
  await apiRequest('/location', { method: 'DELETE' });
}

export async function createLocationShare({ expiresInMinutes } = {}) {
  const data = await apiRequest('/location/share', {
    method: 'POST',
    body:
      expiresInMinutes === undefined
        ? {}
        : { expiresInMinutes },
  });

  const share = data?.data?.share;
  if (share?.token) {
    share.fullUrl = `${getApiOrigin()}/api/location/share/${share.token}`;
  }
  return share;
}

export async function revokeLocationShare() {
  await apiRequest('/location/share', { method: 'DELETE' });
}
