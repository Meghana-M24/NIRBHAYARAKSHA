import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  'test-only-placeholder-not-a-real-secret-0123456789abcdef';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.LOG_LEVEL = 'error';
delete process.env.GEMINI_API_KEY;

const { default: SafetyTimer } = await import('../models/SafetyTimer.js');
const { default: EmergencyEvent } = await import('../models/EmergencyEvent.js');
const { default: EmergencyNotification } = await import(
  '../models/EmergencyNotification.js'
);
const { createSimulatedNotifications } = await import(
  '../services/notification.service.js'
);
const { expireDueSafetyTimers } = await import(
  '../services/safetyTimer.service.js'
);
const {
  getActiveSafetyTimer,
  getLatestSafetyTimer,
} = await import('../controllers/safetyTimer.controller.js');
const { logger } = await import('../utils/logger.js');

function makeRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('expireDueSafetyTimers creates an emergency event and simulated notification records', async () => {
  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
  };

  const timerDoc = {
    _id: 'timer1',
    user: 'user1',
    isDuress: false,
    message: 'Walking home',
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
  };

  let createdEventPayload;
  let updatePayload;
  let insertedNotifications;
  const eventDoc = {
    _id: 'event1',
    contacts: timerDoc.contacts,
  };

  SafetyTimer.find = () => ({
    select() {
      return {
        limit: async () => [timerDoc],
      };
    },
  });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async (payload) => {
    createdEventPayload = payload;
    return eventDoc;
  };
  EmergencyNotification.insertMany = async (records) => {
    insertedNotifications = records;
    return records.map((record, index) => ({
      ...record,
      _id: `n${index + 1}`,
      event: { toString: () => String(record.event) },
      contactPhone: record.contactPhone,
    }));
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    updatePayload = payload;
    return { modifiedCount: 1 };
  };

  try {
    const count = await expireDueSafetyTimers();

    assert.equal(count, 1);
    assert.equal(createdEventPayload.user, 'user1');
    assert.equal(createdEventPayload.status, 'active');
    assert.equal(createdEventPayload.isDuress, false);
    assert.equal(createdEventPayload.message, 'Safety timer expired: Walking home');
    assert.deepEqual(createdEventPayload.contacts, timerDoc.contacts);
    assert.equal(insertedNotifications.length, 1);
    assert.equal(insertedNotifications[0].status, 'simulated');
    assert.equal(insertedNotifications[0].provider, 'simulated');
    assert.equal(updatePayload.$set.sosEvent, 'event1');
    assert.equal(updatePayload.$set.notificationStatus, 'simulated');
    assert.equal(updatePayload.$set.notificationCount, 1);
    assert.equal(updatePayload.$set.notificationError, null);
  } finally {
    SafetyTimer.find = original.find;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
  }
});

test('expireDueSafetyTimers handles no-contacts as not_applicable without failing', async () => {
  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
  };

  const timerDoc = {
    _id: 'timerNoContacts',
    user: 'userNC',
    isDuress: false,
    message: '',
    contacts: [],
  };
  const eventDoc = { _id: 'eventNC', contacts: [] };
  let insertManyCalled = false;
  let updatePayload;

  SafetyTimer.find = () => ({ select() { return { limit: async () => [timerDoc] }; } });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async () => eventDoc;
  EmergencyNotification.insertMany = async () => {
    insertManyCalled = true;
    return [];
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    updatePayload = payload;
    return { modifiedCount: 1 };
  };

  try {
    const count = await expireDueSafetyTimers();

    assert.equal(count, 1);
    assert.equal(insertManyCalled, false);
    assert.equal(updatePayload.$set.sosEvent, 'eventNC');
    assert.equal(updatePayload.$set.notificationStatus, 'not_applicable');
    assert.equal(updatePayload.$set.notificationCount, 0);
    assert.equal(updatePayload.$set.notificationError, null);
  } finally {
    SafetyTimer.find = original.find;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
  }
});

test('expireDueSafetyTimers reports notification-record creation failure and still records expiry', async () => {
  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
    error: logger.error,
  };

  const timerDoc = {
    _id: 'timer2',
    user: 'user2',
    isDuress: false,
    message: '',
    contacts: [{ name: 'B', phone: '8888888888', relationship: 'parent' }],
  };
  const eventDoc = { _id: 'event2', contacts: timerDoc.contacts };
  let updatePayload;
  const errorLogs = [];
  const originalStderrWrite = process.stderr.write;

  SafetyTimer.find = () => ({
    select() {
      return { limit: async () => [timerDoc] };
    },
  });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async () => eventDoc;
  EmergencyNotification.insertMany = async () => {
    throw new Error('db write failed');
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    updatePayload = payload;
    return { modifiedCount: 1 };
  };
  process.stderr.write = (chunk, ...args) => {
    const text = String(chunk);
    for (const line of text.split('\n').filter(Boolean)) {
      try {
        const parsed = JSON.parse(line);
        if (parsed?.level === 'error') errorLogs.push(parsed);
      } catch {
        // ignore non-JSON output
      }
    }
    return true;
  };

  try {
    const count = await expireDueSafetyTimers();

    assert.equal(count, 1);
    assert.equal(updatePayload.$set.sosEvent, 'event2');
    assert.equal(updatePayload.$set.notificationStatus, 'failed');
    assert.equal(updatePayload.$set.notificationCount, 0);
    assert.match(updatePayload.$set.notificationError, /db write failed/);

    const failureLog = errorLogs.find(
      (entry) => entry.message === 'Safety timer notification record creation failed'
    );
    assert.ok(failureLog, 'structured notification failure log should be emitted');
    assert.equal(failureLog.timerId, 'timer2');
    assert.equal(failureLog.eventId, 'event2');
    assert.equal(failureLog.errorMessage, 'db write failed');
  } finally {
    process.stderr.write = originalStderrWrite;
    SafetyTimer.find = original.find;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
  }
});

test('expireDueSafetyTimers reverts timer when emergency-event creation fails', async () => {
  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
  };

  const timerDoc = {
    _id: 'timerRevert',
    user: 'userR',
    isDuress: false,
    message: '',
    contacts: [{ name: 'C', phone: '7777777777', relationship: 'friend' }],
  };

  let revertPayload;
  let insertManyCalled = false;

  SafetyTimer.find = () => ({ select() { return { limit: async () => [timerDoc] }; } });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async () => {
    throw new Error('event create failed');
  };
  EmergencyNotification.insertMany = async () => {
    insertManyCalled = true;
    return [];
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    revertPayload = payload;
    return { modifiedCount: 1 };
  };

  try {
    const count = await expireDueSafetyTimers();

    assert.equal(count, 0);
    assert.equal(insertManyCalled, false);
    assert.equal(revertPayload.$set.status, 'active');
    assert.equal(revertPayload.$set.expiredAt, null);
  } finally {
    SafetyTimer.find = original.find;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
  }
});

test('getLatestSafetyTimer returns 404 when no timer exists and is scoped to user', async () => {
  const originalFindOne = SafetyTimer.findOne;
  let queryFilter;

  SafetyTimer.findOne = (filter) => {
    queryFilter = filter;
    return {
      sort() {
        return {
          populate: async () => null,
        };
      },
    };
  };

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getLatestSafetyTimer(req, res);

    assert.deepEqual(queryFilter, { user: 'user1' });
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /No safety timer found/);
  } finally {
    SafetyTimer.findOne = originalFindOne;
  }
});

test('getLatestSafetyTimer returns expired timer with emergency event info (scoped to user)', async () => {
  const originalFindOne = SafetyTimer.findOne;
  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const startedAt = new Date('2026-04-06T09:36:45.000Z');
  let queryFilter;

  SafetyTimer.findOne = (filter) => {
    queryFilter = filter;
    return {
      sort() {
        return {
          populate: async () => ({
            _id: 'timer3',
            status: 'expired',
            durationMinutes: 30,
            message: 'Walking home',
            startedAt,
            expiresAt: expiredAt,
            checkedInAt: null,
            expiredAt,
            contacts: [{ phone: '9999999999' }],
            sosEvent: {
              _id: 'event3',
              status: 'active',
              message: 'Safety timer expired: Walking home',
              contacts: [{ phone: '9999999999' }],
              triggeredAt: expiredAt,
              cancelledAt: null,
            },
            notificationStatus: 'simulated',
            notificationCount: 1,
            notificationError: null,
          }),
        };
      },
    };
  };

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getLatestSafetyTimer(req, res);

    assert.deepEqual(queryFilter, { user: 'user1' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.timer.status, 'expired');
    assert.equal(res.body.data.timer.sosEventId, 'event3');
    assert.equal(res.body.data.timer.notificationStatus, 'simulated');
    assert.equal(res.body.data.timer.notificationCount, 1);
    assert.equal(res.body.data.timer.notificationError, undefined);
    assert.equal(res.body.data.emergencyEvent.id, 'event3');
    assert.equal(res.body.data.emergencyEvent.contactCount, 1);
  } finally {
    SafetyTimer.findOne = originalFindOne;
  }
});

test('getLatestSafetyTimer keeps active timer behavior data shape', async () => {
  const originalFindOne = SafetyTimer.findOne;
  const startedAt = new Date();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  SafetyTimer.findOne = () => ({
    sort() {
      return {
        populate: async () => ({
          _id: 'timer4',
          status: 'active',
          durationMinutes: 5,
          message: '',
          startedAt,
          expiresAt,
          checkedInAt: null,
          expiredAt: null,
          contacts: [],
          sosEvent: null,
          notificationStatus: 'not_applicable',
          notificationCount: 0,
          notificationError: null,
        }),
      };
    },
  });

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getLatestSafetyTimer(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.timer.status, 'active');
    assert.equal(res.body.data.timer.sosEventId, null);
    assert.equal(res.body.data.emergencyEvent, null);
    assert.ok(res.body.data.timer.secondsRemaining > 0);
  } finally {
    SafetyTimer.findOne = originalFindOne;
  }
});

test('getActiveSafetyTimer remains unchanged (active-only, scoped, 404 when none)', async () => {
  const originalFindOne = SafetyTimer.findOne;
  const filters = [];

  SafetyTimer.findOne = (filter) => {
    filters.push(filter);
    return {
      sort() {
        return Promise.resolve(null);
      },
    };
  };

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getActiveSafetyTimer(req, res);

    assert.deepEqual(filters[0], { user: 'user1', status: 'active' });
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.message, 'No active safety timer');

    const startedAt = new Date();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    SafetyTimer.findOne = (filter) => {
      filters.push(filter);
      return {
        sort() {
          return Promise.resolve({
            _id: 'timerActive',
            status: 'active',
            durationMinutes: 5,
            message: '',
            startedAt,
            expiresAt,
            checkedInAt: null,
            expiredAt: null,
            contacts: [],
            sosEvent: null,
            notificationStatus: 'unknown',
            notificationCount: 0,
            notificationError: null,
          });
        },
      };
    };

    const res2 = makeRes();
    await getActiveSafetyTimer(req, res2);
    assert.deepEqual(filters[1], { user: 'user1', status: 'active' });
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.data.timer.status, 'active');
    assert.equal(res2.body.data.timer.sosEventId, null);
    assert.equal(res2.body.data.timer.notificationError, undefined);
  } finally {
    SafetyTimer.findOne = originalFindOne;
  }
});

test('getLatestSafetyTimer returns unknown notification outcome for legacy records', async () => {
  const originalFindOne = SafetyTimer.findOne;
  const expiredAt = new Date('2026-04-06T10:06:45.000Z');

  SafetyTimer.findOne = () => ({
    sort() {
      return {
        populate: async () => ({
          _id: 'timerLegacy',
          status: 'expired',
          durationMinutes: 30,
          message: '',
          startedAt: new Date('2026-04-06T09:36:45.000Z'),
          expiresAt: expiredAt,
          checkedInAt: null,
          expiredAt,
          contacts: [{ phone: '9999999999' }],
          sosEvent: { _id: 'eventLegacy', status: 'active', message: 'Safety timer expired', contacts: [{}], triggeredAt: expiredAt, cancelledAt: null },
          // no notificationStatus/notificationCount/notificationError (legacy doc)
        }),
      };
    },
  });

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getLatestSafetyTimer(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.timer.notificationStatus, 'unknown');
    assert.equal(res.body.data.timer.notificationCount, 0);
    assert.equal(res.body.data.timer.notificationError, undefined);
  } finally {
    SafetyTimer.findOne = originalFindOne;
  }
});

test('createSimulatedNotifications creates simulated records (no real delivery)', async () => {
  const originalInsertMany = EmergencyNotification.insertMany;

  let inserted;
  EmergencyNotification.insertMany = async (records) => {
    inserted = records;
    return records.map((r, i) => ({
      ...r,
      _id: `n${i + 1}`,
      event: { toString: () => String(r.event) },
      contactPhone: r.contactPhone,
    }));
  };

  try {
    const notifications = await createSimulatedNotifications({
      _id: 'event9',
      user: 'user9',
      contacts: [{ name: 'C', phone: '7777777777', relationship: 'friend' }],
    });

    assert.equal(notifications.length, 1);
    assert.equal(inserted[0].status, 'simulated');
    assert.equal(inserted[0].provider, 'simulated');
    assert.equal(inserted[0].channel, 'sms');
  } finally {
    EmergencyNotification.insertMany = originalInsertMany;
  }
});
