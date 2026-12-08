import { apiRequest } from './api';

export async function getActiveTimer() {
  const data = await apiRequest('/safety-timer');
  return data?.data?.timer ?? null;
}

export async function getLatestTimer() {
  const data = await apiRequest('/safety-timer/latest');
  return {
    timer: data?.data?.timer ?? null,
    emergencyEvent: data?.data?.emergencyEvent ?? null,
  };
}

export async function startTimer({ pin, durationMinutes, message }) {
  const data = await apiRequest('/safety-timer', {
    method: 'POST',
    body: { pin, durationMinutes, message },
  });
  return data?.data?.timer;
}

export async function checkInTimer() {
  const data = await apiRequest('/safety-timer/check-in', {
    method: 'PATCH',
  });
  return data?.data?.timer;
}
