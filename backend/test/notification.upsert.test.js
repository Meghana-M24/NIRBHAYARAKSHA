import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  'test-only-placeholder-not-a-real-secret-0123456789abcdef';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.LOG_LEVEL = 'error';
delete process.env.GEMINI_API_KEY;

const { default: EmergencyNotification } = await import(
  '../models/EmergencyNotification.js'
);
const { createSimulatedNotifications } = await import(
  '../services/notification.service.js'
);

const MONGO_URI =
  process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/nirbhaya_notification_test';
const canConnect = async () => {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 2000 });
    return true;
  } catch {
    return false;
  }
};

test('createSimulatedNotifications upserts notification record without timestamp path conflicts (idempotent)', async (t) => {
  const connected = await canConnect();
  if (!connected) {
    // Fail loudly rather than skipping silently; this test is the regression
    // reproduction for the production MongoServerError.
    assert.fail(
      `MongoDB not reachable at ${MONGO_URI}; cannot run notification upsert regression test`
    );
  }

  t.after(async () => {
    await EmergencyNotification.deleteMany({});
    await mongoose.disconnect();
  });

  await EmergencyNotification.deleteMany({});
  await EmergencyNotification.syncIndexes();

  const event = {
    _id: new mongoose.Types.ObjectId(),
    user: new mongoose.Types.ObjectId(),
    contacts: [{ name: 'Asha', phone: '9999999999', relationship: 'friend' }],
  };

  // First call: creates the notification record. Before the fix this threw:
  // MongoServerError: Updating the path 'updatedAt' would create a conflict at 'updatedAt'
  const first = await createSimulatedNotifications(event);
  assert.equal(first.length, 1);
  assert.equal(first[0].contactPhone, '9999999999');
  assert.equal(first[0].status, 'simulated');
  assert.equal(String(first[0].event), String(event._id));
  assert.ok(first[0].createdAt instanceof Date);
  assert.ok(first[0].updatedAt instanceof Date);

  // Second call: must reuse existing record (idempotent), not duplicate or error.
  const second = await createSimulatedNotifications(event);
  assert.equal(second.length, 1);
  assert.equal(String(second[0]._id), String(first[0]._id));

  const count = await EmergencyNotification.countDocuments({ event: event._id });
  assert.equal(count, 1);

  // Unique index on { event, contactPhone } must remain intact.
  const indexes = await EmergencyNotification.collection.indexes();
  const uniqueEventContact = indexes.find(
    (idx) =>
      idx.unique === true &&
      idx.key?.event === 1 &&
      idx.key?.contactPhone === 1
  );
  assert.ok(uniqueEventContact, 'unique {event, contactPhone} index must exist');
});
