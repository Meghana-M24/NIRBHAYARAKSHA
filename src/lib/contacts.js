import { apiRequest } from './api';

export async function listContacts() {
  const data = await apiRequest('/contacts');
  return data?.data?.contacts ?? [];
}

export async function createContact(contact) {
  const data = await apiRequest('/contacts', {
    method: 'POST',
    body: contact,
  });

  return data?.data?.contact;
}

export async function updateContact(id, updates) {
  const data = await apiRequest(`/contacts/${id}`, {
    method: 'PATCH',
    body: updates,
  });

  return data?.data?.contact;
}

export async function deleteContact(id) {
  await apiRequest(`/contacts/${id}`, { method: 'DELETE' });
}
