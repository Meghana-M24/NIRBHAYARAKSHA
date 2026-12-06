import { useEffect, useState } from 'react';

import { createContact, deleteContact, listContacts, updateContact } from '../lib/contacts';
import './TrustedContacts.css';

const EMPTY = { name: '', phone: '', relationship: '', priority: '' };

function sortContacts(list) {
  return [...list].sort((a, b) => {
    const aRank = Number.isInteger(a.priority) ? a.priority : 4;
    const bRank = Number.isInteger(b.priority) ? b.priority : 4;

    if (aRank !== bRank) {
      return aRank - bRank;
    }

    return new Date(a.createdAt ?? 0) - new Date(b.createdAt ?? 0);
  });
}

function TrustedContacts() {
  const [contacts, setContacts] = useState([]);
  const [formData, setFormData] = useState(EMPTY);
  const [editId, setEditId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listContacts()
      .then((items) => { if (active) { setContacts(items); setLoading(false); } })
      .catch((err) => { if (active) { setError(err.message || 'Unable to load contacts.'); setLoading(false); } });
    return () => { active = false; };
  }, []);

  function handleChange(e) { setFormData({ ...formData, [e.target.name]: e.target.value }); }

  async function handleSubmit(e) {
    e.preventDefault(); setMessage(''); setError('');
    try {
      if (editId) {
        const updated = await updateContact(editId, formData);
        setContacts((c) =>
          sortContacts(c.map((x) => (x._id === editId ? updated : x)))
        );
        setMessage('Contact updated.');
      } else {
        const created = await createContact(formData);
        setContacts((c) => sortContacts([...c, created]));
        setMessage('Contact added.');
      }
      setEditId(null); setFormData(EMPTY);
    } catch (err) { setError(err.message || 'Unable to save contact.'); }
  }

  function handleEdit(c) { setEditId(c._id); setFormData({ name: c.name || '', phone: c.phone || '', relationship: c.relationship || '', priority: c.priority ? String(c.priority) : '' }); }

  async function handleDelete(id) {
    setMessage(''); setError('');
    try {
      await deleteContact(id);
      setContacts((c) => c.filter((x) => x._id !== id));
      if (editId === id) { setEditId(null); setFormData(EMPTY); }
      setMessage('Contact removed.');
    } catch (err) { setError(err.message || 'Unable to delete contact.'); }
  }

  return (
    <div className="trusted-page">
      <div className="trusted-container">
        <div className="trusted-header">
          <h1>Trusted Contacts</h1>
          <p>Your safety circle. Add people you trust who can be contacted during emergencies.</p>
        </div>
        <div className="trusted-content">
          <div className="contact-form-card">
            <h2>{editId ? 'Edit Contact' : 'Add New Contact'}</h2>
            <form onSubmit={handleSubmit}>
              <label>Full Name</label>
              <input type="text" name="name" placeholder="Enter contact name" value={formData.name} onChange={handleChange} required />
              <label>Phone Number</label>
              <input type="tel" name="phone" placeholder="Enter 10-digit phone number" value={formData.phone} onChange={handleChange} pattern="[0-9]{10}" title="Enter a valid 10-digit phone number" required />
              <label>Relationship</label>
              <select name="relationship" value={formData.relationship} onChange={handleChange} required>
                <option value="">Select relationship</option>
                <option value="Family">Family</option>
                <option value="Friend">Friend</option>
                <option value="Relative">Relative</option>
                <option value="Colleague">Colleague</option>
                <option value="Other">Other</option>
              </select>
              <label>Escalation Priority (optional)</label>
              <select name="priority" value={formData.priority} onChange={handleChange}>
                <option value="">No priority</option>
                <option value="1">1 — Highest</option>
                <option value="2">2 — Medium</option>
                <option value="3">3 — Low</option>
              </select>
              <button type="submit" className="save-contact-btn">{editId ? 'Update Contact' : 'Save Contact'}</button>
            </form>
          </div>
          <div className="contacts-list-card">
            <h2>My Emergency Circle</h2>
            <p className="contacts-subtitle">People who matter when every second counts.</p>
            {error && <p className="contacts-subtitle">{error}</p>}
            {message && <p className="contacts-subtitle">{message}</p>}
            {loading ? <p className="contacts-subtitle">Loading contacts…</p> : contacts.length === 0 ? (
              <div className="empty-contacts">
                <div className="empty-icon">♡</div>
                <h3>No contacts added yet</h3>
                <p>Add your trusted people to build your safety circle.</p>
              </div>
            ) : (
              <div className="contacts-list">
                {contacts.map((contact) => (
                  <div className="contact-item" key={contact._id}>
                    <div className="contact-avatar">{(contact.name || '?').charAt(0).toUpperCase()}</div>
                    <div className="contact-details">
                      <h3>{contact.name}</h3>
                      <p>{contact.phone}</p>
                      <span>
                        {contact.relationship}
                        {Number.isInteger(contact.priority)
                          ? ` · Priority ${contact.priority}`
                          : ''}
                      </span>
                    </div>
                    <div className="contact-actions">
                      <button type="button" onClick={() => handleEdit(contact)}>Edit</button>
                      <button type="button" onClick={() => handleDelete(contact._id)}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default TrustedContacts;
