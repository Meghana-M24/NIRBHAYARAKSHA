import { apiRequest } from './api';

export async function sendAiMessage(message, history = []) {
  const data = await apiRequest('/ai/assistant', {
    method: 'POST',
    body: { message, history },
  });

  return data?.data ?? data;
}
