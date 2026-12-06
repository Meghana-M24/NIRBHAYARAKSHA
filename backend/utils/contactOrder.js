// Contacts with a priority are ordered first (1 = highest), followed by
// contacts without a priority. Ties are broken by creation time.
function priorityRank(contact) {
  const value = contact?.priority;
  return Number.isInteger(value) ? value : 4;
}

export function compareContactsByPriority(a, b) {
  const priorityDifference = priorityRank(a) - priorityRank(b);

  if (priorityDifference !== 0) {
    return priorityDifference;
  }

  return new Date(a.createdAt ?? 0) - new Date(b.createdAt ?? 0);
}

export function sortContactsByPriority(contacts) {
  return [...contacts].sort(compareContactsByPriority);
}
