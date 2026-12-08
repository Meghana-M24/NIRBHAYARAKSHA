import EmergencyNotification from '../models/EmergencyNotification.js';
import { logger } from '../utils/logger.js';

function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

function normalizeContacts(contacts) {
  const seen = new Set();
  const normalized = [];

  for (const contact of contacts || []) {
    const phone = typeof contact?.phone === 'string' ? contact.phone.trim() : '';
    if (!phone || seen.has(phone)) {
      continue;
    }
    seen.add(phone);
    normalized.push({
      name: contact.name,
      phone,
      relationship: contact.relationship,
    });
  }

  return normalized;
}

async function upsertSimulatedNotification(event, contact) {
  const filter = { event: event._id, contactPhone: contact.phone };

  try {
    const result = await EmergencyNotification.updateOne(
      filter,
      {
        // Timestamps (createdAt/updatedAt) are managed by Mongoose schema
        // `timestamps: true` to avoid conflicting update paths.
        $setOnInsert: {
          event: event._id,
          user: event.user,
          contactName: contact.name,
          contactPhone: contact.phone,
          contactRelationship: contact.relationship,
          channel: 'sms',
          status: 'simulated',
          provider: 'simulated',
          providerMessageId: null,
          error: null,
          sentAt: null,
        },
      },
      { upsert: true }
    );

    return {
      created: result?.upsertedCount === 1,
      duplicate: false,
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return { created: false, duplicate: true };
    }
    throw error;
  }
}

export async function createSimulatedNotifications(event) {
  if (!event.contacts || event.contacts.length === 0) {
    return [];
  }

  const contacts = normalizeContacts(event.contacts);
  if (contacts.length === 0) {
    return [];
  }

  let createdCount = 0;
  let duplicateCount = 0;

  for (const contact of contacts) {
    const result = await upsertSimulatedNotification(event, contact);
    if (result.created) {
      createdCount += 1;
      const maskedPhone = `******${contact.phone.slice(-4)}`;
      logger.info('simulated SMS notification', {
        eventId: String(event._id),
        contact: maskedPhone,
      });
    } else {
      duplicateCount += 1;
    }
  }

  const notifications = await EmergencyNotification.find({ event: event._id }).sort({
    createdAt: 1,
  });

  if (createdCount === 0 && notifications.length > 0) {
    logger.info('simulated SMS notifications reused', {
      eventId: String(event._id),
      notificationCount: notifications.length,
      duplicateCount,
    });
  } else if (duplicateCount > 0) {
    logger.info('simulated SMS notifications partially reused', {
      eventId: String(event._id),
      createdCount,
      reusedCount: Math.max(0, notifications.length - createdCount),
      duplicateCount,
    });
  }

  return notifications;
}
