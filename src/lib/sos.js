import { apiRequest } from './api';

export async function triggerSos({ pin, message, location }) {
  const data = await apiRequest('/sos', {
    method: 'POST',
    body: { pin, message, location },
  });

  return data?.data ?? data;
}

export async function listSosEvents() {
  const data = await apiRequest('/sos');
  return data?.data ?? {};
}

export async function cancelSosEvent(id) {
  const data = await apiRequest(`/sos/${id}/cancel`, {
    method: 'PATCH',
  });

  return data?.data ?? data;
}
