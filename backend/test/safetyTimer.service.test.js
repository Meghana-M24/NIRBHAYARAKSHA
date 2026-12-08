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
const { expireDueSafetyTimers, expireOverdueSafetyTimer, persistEventLink, releaseRecoveryClaim } = await import(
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
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const timerDoc = {
    _id: 'timer1',
    user: 'user1',
    isDuress: false,
    message: 'Walking home',
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
  };

  let createdEventPayload;
  const updatePayloads = [];
  let insertedNotifications;
  const eventDoc = {
    _id: 'event1',
    contacts: timerDoc.contacts,
  };

  let findCalls = 0;
  SafetyTimer.find = () => ({
    select() {
      return {
        limit: async () => {
          findCalls += 1;
          return findCalls === 1 ? [timerDoc] : [];
        },
      };
    },
  });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async (payload) => {
    createdEventPayload = payload;
    return eventDoc;
  };
  EmergencyNotification.find = () => ({
    sort: async () => [
      {
        _id: 'n1',
        event: 'event1',
        contactPhone: '9999999999',
        status: 'simulated',
        provider: 'simulated',
      },
    ],
  });
  EmergencyNotification.updateOne = async (filter, update) => {
    insertedNotifications = [update.$setOnInsert];
    assert.deepEqual(filter, { event: 'event1', contactPhone: '9999999999' });
    return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    updatePayloads.push(payload);
    return { matchedCount: 1, modifiedCount: 1 };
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

    // Event link is persisted before notifications, then outcome is persisted.
    assert.ok(updatePayloads.some((p) => p?.$set?.sosEvent === 'event1'));
    const finalOutcome = updatePayloads.find((p) => p?.$set?.notificationStatus !== undefined);
    assert.equal(finalOutcome.$set.sosEvent, 'event1');
    assert.equal(finalOutcome.$set.notificationStatus, 'simulated');
    assert.equal(finalOutcome.$set.notificationCount, 1);
    assert.equal(finalOutcome.$set.notificationError, null);
  } finally {
    SafetyTimer.find = original.find;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('expireDueSafetyTimers handles no-contacts as not_applicable without failing', async () => {
  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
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
  const updatePayloads = [];

  let findCalls = 0;
  SafetyTimer.find = () => ({ select() { return { limit: async () => { findCalls += 1; return findCalls === 1 ? [timerDoc] : []; } }; } });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async () => eventDoc;
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.insertMany = async () => {
    insertManyCalled = true;
    return [];
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    updatePayloads.push(payload);
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    const count = await expireDueSafetyTimers();

    assert.equal(count, 1);
    assert.equal(insertManyCalled, false);
    assert.ok(updatePayloads.some((p) => p?.$set?.sosEvent === 'eventNC'));
    const finalOutcome = updatePayloads.find((p) => p?.$set?.notificationStatus !== undefined);
    assert.equal(finalOutcome.$set.sosEvent, 'eventNC');
    assert.equal(finalOutcome.$set.notificationStatus, 'not_applicable');
    assert.equal(finalOutcome.$set.notificationCount, 0);
    assert.equal(finalOutcome.$set.notificationError, null);
  } finally {
    SafetyTimer.find = original.find;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('expireDueSafetyTimers reports notification-record creation failure and still records expiry', async () => {
  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const timerDoc = {
    _id: 'timer2',
    user: 'user2',
    isDuress: false,
    message: '',
    contacts: [{ name: 'B', phone: '8888888888', relationship: 'parent' }],
  };
  const eventDoc = { _id: 'event2', contacts: timerDoc.contacts };
  const updatePayloads = [];
  const errorLogs = [];
  const originalStderrWrite = process.stderr.write;

  let findCalls = 0;
  SafetyTimer.find = () => ({
    select() {
      return { limit: async () => { findCalls += 1; return findCalls === 1 ? [timerDoc] : []; } };
    },
  });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async () => eventDoc;
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.updateOne = async () => {
    throw new Error('db write failed');
  };
  EmergencyNotification.insertMany = async () => {
    throw new Error('db write failed');
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    updatePayloads.push(payload);
    return { matchedCount: 1, modifiedCount: 1 };
  };
  process.stderr.write = (chunk) => {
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

    // Event was created and linked before/with outcome; no revert to active.
    const linkUpdate = updatePayloads.find((p) => p?.$set?.sosEvent === 'event2' && p?.$set?.notificationStatus === undefined);
    assert.ok(linkUpdate, 'event link should be persisted even when notifications fail');
    const revertUpdate = updatePayloads.find((p) => p?.$set?.status === 'active');
    assert.equal(revertUpdate, undefined);

    const finalOutcome = updatePayloads.find((p) => p?.$set?.notificationStatus === 'failed');
    assert.ok(finalOutcome, 'failed notification outcome should be persisted');
    assert.equal(finalOutcome.$set.sosEvent, 'event2');
    assert.equal(finalOutcome.$set.notificationCount, 0);
    assert.match(finalOutcome.$set.notificationError, /db write failed/);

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
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('expireDueSafetyTimers reverts timer when emergency-event creation fails', async () => {
  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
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

  let findCalls = 0;
  SafetyTimer.find = () => ({ select() { return { limit: async () => { findCalls += 1; return findCalls === 1 ? [timerDoc] : []; } }; } });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async () => {
    throw new Error('event create failed');
  };
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.insertMany = async () => {
    insertManyCalled = true;
    return [];
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    revertPayload = payload;
    return { matchedCount: 1, modifiedCount: 1 };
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
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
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

test('getLatestSafetyTimer self-heals an overdue active timer on read', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const now = Date.now();
  const overdueTimer = {
    _id: 'timerOverdue',
    user: 'user1',
    status: 'active',
    durationMinutes: 30,
    message: 'late',
    startedAt: new Date(now - 60 * 60 * 1000),
    expiresAt: new Date(now - 5 * 60 * 1000),
    checkedInAt: null,
    expiredAt: null,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
    isDuress: false,
    notificationStatus: 'unknown',
    notificationCount: 0,
    notificationError: null,
  };

  const expiredTimer = {
    ...overdueTimer,
    status: 'expired',
    expiredAt: new Date(now),
    sosEvent: {
      _id: 'eventOverdue',
      status: 'active',
      message: 'Safety timer expired: late',
      contacts: overdueTimer.contacts,
      triggeredAt: new Date(now),
      cancelledAt: null,
    },
    notificationStatus: 'simulated',
    notificationCount: 1,
  };

  let findOneCalls = 0;
  let findOneAndUpdateFilter;
  let createdEventPayload;

  SafetyTimer.findOne = (filter) => {
    findOneCalls += 1;
    assert.deepEqual(filter, { user: 'user1' });
    return {
      sort() {
        return {
          populate: async () => (findOneCalls === 1 ? overdueTimer : expiredTimer),
        };
      },
    };
  };

  SafetyTimer.findOneAndUpdate = (filter) => {
    findOneAndUpdateFilter = filter;
    return {
      select: async () => ({ ...overdueTimer, status: 'expired', expiredAt: new Date(now) }),
    };
  };

  EmergencyEvent.create = async (payload) => {
    createdEventPayload = payload;
    return { _id: 'eventOverdue', contacts: overdueTimer.contacts };
  };
  EmergencyNotification.find = () => ({ sort: async () => [{ _id: 'n1', event: 'eventOverdue', contactPhone: '9999999999', status: 'simulated', provider: 'simulated' }] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });
  SafetyTimer.updateOne = async () => ({ matchedCount: 1, modifiedCount: 1 });

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getLatestSafetyTimer(req, res);

    assert.equal(findOneCalls, 2);
    assert.equal(String(findOneAndUpdateFilter._id), 'timerOverdue');
    assert.equal(findOneAndUpdateFilter.status, 'active');
    assert.ok(findOneAndUpdateFilter.expiresAt.$lte instanceof Date);
    assert.equal(createdEventPayload.user, 'user1');
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.timer.status, 'expired');
    assert.equal(res.body.data.emergencyEvent.id, 'eventOverdue');
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('getLatestSafetyTimer does not self-heal a non-expired active timer', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
  };

  const activeTimer = {
    _id: 'timerActiveFuture',
    status: 'active',
    durationMinutes: 30,
    message: '',
    startedAt: new Date(),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    checkedInAt: null,
    expiredAt: null,
    contacts: [],
    sosEvent: null,
    notificationStatus: 'unknown',
    notificationCount: 0,
    notificationError: null,
  };

  let findOneCalls = 0;
  let updateCalled = false;
  SafetyTimer.findOne = () => {
    findOneCalls += 1;
    return { sort() { return { populate: async () => activeTimer }; } };
  };
  SafetyTimer.findOneAndUpdate = () => {
    updateCalled = true;
    return { select: async () => null };
  };

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getLatestSafetyTimer(req, res);

    assert.equal(findOneCalls, 1);
    assert.equal(updateCalled, false);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.timer.status, 'active');
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
  }
});

test('getLatestSafetyTimer does not re-process an already expired timer', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
  };

  const expiredTimer = {
    _id: 'timerAlreadyExpired',
    status: 'expired',
    durationMinutes: 30,
    message: '',
    startedAt: new Date(Date.now() - 60 * 60 * 1000),
    expiresAt: new Date(Date.now() - 30 * 60 * 1000),
    checkedInAt: null,
    expiredAt: new Date(Date.now() - 30 * 60 * 1000),
    contacts: [],
    sosEvent: { _id: 'event1', status: 'active', message: 'Safety timer expired', contacts: [], triggeredAt: new Date(), cancelledAt: null },
    notificationStatus: 'simulated',
    notificationCount: 1,
    notificationError: null,
  };

  let updateCalled = false;
  SafetyTimer.findOne = () => ({ sort() { return { populate: async () => expiredTimer }; } });
  SafetyTimer.findOneAndUpdate = () => {
    updateCalled = true;
    return { select: async () => null };
  };

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getLatestSafetyTimer(req, res);

    assert.equal(updateCalled, false);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.timer.status, 'expired');
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
  }
});

test('getLatestSafetyTimer leaves checked-in timer unchanged', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
  };

  const checkedInTimer = {
    _id: 'timerCheckedIn',
    status: 'checked_in',
    durationMinutes: 30,
    message: '',
    startedAt: new Date(Date.now() - 60 * 60 * 1000),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    checkedInAt: new Date(),
    expiredAt: null,
    contacts: [],
    sosEvent: null,
    notificationStatus: 'unknown',
    notificationCount: 0,
    notificationError: null,
  };

  let updateCalled = false;
  SafetyTimer.findOne = () => ({ sort() { return { populate: async () => checkedInTimer }; } });
  SafetyTimer.findOneAndUpdate = () => { updateCalled = true; return { select: async () => null }; };

  try {
    const req = { user: { _id: 'user1' } };
    const res = makeRes();
    await getLatestSafetyTimer(req, res);

    assert.equal(updateCalled, false);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.timer.status, 'checked_in');
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
  }
});

test('concurrent expiry attempts do not duplicate escalation records', async () => {
  const original = {
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const timerDoc = {
    _id: 'timerConcurrent',
    user: 'userC',
    isDuress: false,
    message: '',
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
  };

  let claimCalls = 0;
  let eventCreateCalls = 0;
  let notificationWriteCalls = 0;

  SafetyTimer.findOneAndUpdate = () => ({
    select: async () => {
      claimCalls += 1;
      // Only the first concurrent claimant wins the atomic update.
      return claimCalls === 1 ? { ...timerDoc, status: 'expired', expiredAt: new Date() } : null;
    },
  });
  // Loser sees the already-processed expired timer (event already linked), so no reconciliation.
  SafetyTimer.findById = () => ({
    select: async () => ({ ...timerDoc, status: 'expired', expiredAt: new Date(), sosEvent: 'eventConcurrent' }),
  });
  EmergencyEvent.create = async () => {
    eventCreateCalls += 1;
    return { _id: 'eventConcurrent', contacts: timerDoc.contacts };
  };
  EmergencyNotification.find = () => ({ sort: async () => [{ _id: 'n1', event: 'eventConcurrent', contactPhone: '9999999999', status: 'simulated', provider: 'simulated' }] });
  EmergencyNotification.updateOne = async () => {
    notificationWriteCalls += 1;
    return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
  };
  SafetyTimer.updateOne = async () => ({ matchedCount: 1, modifiedCount: 1 });

  try {
    const [a, b] = await Promise.all([
      expireOverdueSafetyTimer('timerConcurrent', new Date()),
      expireOverdueSafetyTimer('timerConcurrent', new Date()),
    ]);

    assert.equal(claimCalls, 2);
    assert.equal(eventCreateCalls, 1);
    assert.equal(notificationWriteCalls, 1);
    assert.deepEqual(
      [a.expired, b.expired].sort(),
      [false, true]
    );
  } finally {
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});


test('persistEventLink returns failure when update matches zero timer documents', async () => {
  const originalUpdateOne = SafetyTimer.updateOne;
  let seenFilter;
  let seenUpdate;
  SafetyTimer.updateOne = async (filter, update) => {
    seenFilter = filter;
    seenUpdate = update;
    return { matchedCount: 0, modifiedCount: 0 };
  };

  try {
    const result = await persistEventLink('timerX', 'eventX');
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'not_matched');
    assert.equal(String(seenFilter._id), 'timerX');
    assert.deepEqual(seenFilter.$or, [{ sosEvent: null }, { sosEvent: 'eventX' }]);
    assert.deepEqual(seenUpdate, { $set: { sosEvent: 'eventX' } });
  } finally {
    SafetyTimer.updateOne = originalUpdateOne;
  }
});

test('persistEventLink returns success when timer document is matched', async () => {
  const originalUpdateOne = SafetyTimer.updateOne;
  SafetyTimer.updateOne = async () => ({ matchedCount: 1, modifiedCount: 1 });

  try {
    const result = await persistEventLink('timerY', 'eventY');
    assert.equal(result.ok, true);
    assert.equal(result.attempts, 1);
  } finally {
    SafetyTimer.updateOne = originalUpdateOne;
  }
});
test('expireDueSafetyTimers keeps emergency event intact when final outcome update fails after event creation', async () => {
  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const timerDoc = {
    _id: 'timerFinalFail',
    user: 'userFF',
    isDuress: false,
    message: 'help',
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
  };
  const eventDoc = { _id: 'eventFF', contacts: timerDoc.contacts };
  const updatePayloads = [];
  let insertedNotifications = null;
  const errorLogs = [];
  const originalStderrWrite = process.stderr.write;

  let findCalls = 0;
  SafetyTimer.find = () => ({
    select() {
      return { limit: async () => { findCalls += 1; return findCalls === 1 ? [timerDoc] : []; } };
    },
  });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async () => eventDoc;
  EmergencyNotification.find = () => ({ sort: async () => insertedNotifications || [] });
  EmergencyNotification.updateOne = async (_filter, update) => {
    insertedNotifications = [{
      ...update.$setOnInsert,
      _id: 'n1',
      event: { toString: () => String(update.$setOnInsert.event) },
    }];
    return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
  };
  let updateCall = 0;
  SafetyTimer.updateOne = async (_filter, payload) => {
    updateCall += 1;
    updatePayloads.push(payload);
    // 1st call = event link persist (succeeds), 2nd = outcome persist (fails)
    if (updateCall === 2) {
      throw new Error('final outcome write failed');
    }
    return { matchedCount: 1, modifiedCount: 1 };
  };
  process.stderr.write = (chunk) => {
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

    // Expiry still completed (event created) even though final outcome persist failed.
    assert.equal(count, 1);
    assert.equal(insertedNotifications.length, 1);
    assert.ok(updatePayloads.some((p) => p?.$set?.sosEvent === 'eventFF' && p?.$set?.notificationStatus === undefined));

    const failureLog = errorLogs.find(
      (entry) => entry.message === 'Safety timer expiry outcome persistence failed'
    );
    assert.ok(failureLog, 'outcome persistence failure should be logged');
    assert.equal(failureLog.timerId, 'timerFinalFail');
    assert.equal(failureLog.eventId, 'eventFF');
    assert.equal(failureLog.outcomePersisted, false);
  } finally {
    process.stderr.write = originalStderrWrite;
    SafetyTimer.find = original.find;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('reconciles expired timer with unlinked event without creating duplicate event', async () => {
  const original = {
    find: SafetyTimer.find,
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
    insertMany: EmergencyNotification.insertMany,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerStuck',
    user: 'userS',
    isDuress: false,
    status: 'expired',
    message: 'late',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const existingEvent = {
    _id: 'eventExisting',
    contacts: stuckTimer.contacts,
  };

  let eventCreateCalls = 0;
  let notificationWriteCalls = 0;
  const updatePayloads = [];
  let storedNotifications = [];
  const recoveryClaimToken = 'claim-token-stuck-1';

  let findCalls = 0;
  SafetyTimer.find = () => ({
    select() {
      return {
        limit: async () => {
          findCalls += 1;
          // due timers none, stuck timers returns the stuck timer
          return findCalls === 1 ? [] : [stuckTimer];
        },
      };
    },
  });
  // active-expiry claim fails (timer not active); recovery claim succeeds
  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  // Ownership verification + direct lookups
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.findOne = () => ({ sort: async () => existingEvent });
  EmergencyEvent.create = async () => {
    eventCreateCalls += 1;
    return { _id: 'eventShouldNotCreate', contacts: stuckTimer.contacts };
  };
  // No notification records exist yet for the existing event; reconciliation should create them once.
  EmergencyNotification.find = () => ({
    sort: () => {
      const p = Promise.resolve(storedNotifications);
      p.select = async () => storedNotifications;
      return p;
    },
  });
  EmergencyNotification.updateOne = async (_filter, update) => {
    notificationWriteCalls += 1;
    storedNotifications = [{
      ...update.$setOnInsert,
      _id: 'n1',
      event: { toString: () => String(update.$setOnInsert.event) },
    }];
    return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    updatePayloads.push(payload);
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    const count = await expireDueSafetyTimers();

    assert.equal(count, 0); // no newly expired active timer; reconciliation only
    assert.equal(eventCreateCalls, 0);
    assert.equal(notificationWriteCalls, 1);
    assert.ok(updatePayloads.some((p) => p?.$set?.sosEvent === 'eventExisting'));
    const finalOutcome = updatePayloads.find((p) => p?.$set?.notificationStatus !== undefined);
    assert.equal(finalOutcome.$set.sosEvent, 'eventExisting');
    assert.equal(finalOutcome.$set.notificationStatus, 'simulated');
    assert.equal(finalOutcome.$set.notificationCount, 1);
  } finally {
    SafetyTimer.find = original.find;
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
    EmergencyNotification.insertMany = original.insertMany;
  }
});

test('recovery does not create duplicate notification records when records already exist', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
    insertMany: EmergencyNotification.insertMany,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerStuck2',
    user: 'userS2',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const existingEvent = { _id: 'eventExisting2', contacts: stuckTimer.contacts };
  const existingNotifications = [{ _id: 'n1', contactPhone: '9999999999' }];
  const recoveryClaimToken = 'claim-token-stuck-2';

  let eventCreateCalls = 0;
  let insertManyCalls = 0;
  let upsertedNewRecords = 0;
  const updatePayloads = [];

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  // Initial read sees stuck unlinked timer; claim/link/reconcile happens in service.
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.findOne = () => ({ sort: async () => existingEvent });
  EmergencyEvent.create = async () => { eventCreateCalls += 1; return { _id: 'unexpected' }; };
  EmergencyNotification.find = () => ({
    sort: () => {
      const p = Promise.resolve(existingNotifications);
      p.select = async () => existingNotifications;
      return p;
    },
  });
  EmergencyNotification.updateOne = async () => {
    // Idempotent upsert: existing record found, no new record created.
    return { acknowledged: true, matchedCount: 1, modifiedCount: 0, upsertedCount: 0 };
  };
  EmergencyNotification.insertMany = async () => { insertManyCalls += 1; return []; };
  SafetyTimer.updateOne = async (_filter, payload) => { updatePayloads.push(payload); return { matchedCount: 1, modifiedCount: 1 }; };

  try {
    const result = await expireOverdueSafetyTimer('timerStuck2', new Date());

    assert.equal(result.reconciled, true);
    assert.equal(result.eventId, 'eventExisting2');
    assert.equal(eventCreateCalls, 0);
    assert.equal(insertManyCalls, 0);
    assert.equal(upsertedNewRecords, 0);
    const finalOutcome = updatePayloads.find((p) => p?.$set?.notificationStatus !== undefined);
    assert.equal(finalOutcome.$set.sosEvent, 'eventExisting2');
    assert.equal(finalOutcome.$set.notificationStatus, 'simulated');
    assert.equal(finalOutcome.$set.notificationCount, 1);
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
    EmergencyNotification.insertMany = original.insertMany;
  }
});

test('concurrent recovery attempts do not create duplicate recovery events', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerRace',
    user: 'userRace',
    isDuress: false,
    status: 'expired',
    message: 'late',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };

  let activeClaimCalls = 0;
  let recoveryClaimCalls = 0;
  let eventCreateCalls = 0;
  let notificationUpserts = 0;
  let linked = false;
  const recoveryClaimToken = 'claim-token-race-1';

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') {
        activeClaimCalls += 1;
        return null;
      }
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        recoveryClaimCalls += 1;
        // Only first recovery claimer wins.
        if (recoveryClaimCalls === 1) {
          return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
        }
        return null;
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken && !linked) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
      }
      return null;
    },
  });
  SafetyTimer.findById = () => ({
    select: async () => ({ ...stuckTimer, sosEvent: linked ? 'eventRace' : null }),
  });
  EmergencyEvent.findOne = () => ({ sort: async () => null });
  EmergencyEvent.create = async () => {
    eventCreateCalls += 1;
    return { _id: 'eventRace', contacts: stuckTimer.contacts };
  };
  EmergencyNotification.find = () => ({ sort: async () => [{ _id: 'n1', event: 'eventRace', contactPhone: '9999999999' }] });
  EmergencyNotification.updateOne = async () => {
    notificationUpserts += 1;
    return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
  };
  SafetyTimer.updateOne = async (_filter, payload) => {
    if (payload?.$set?.sosEvent === 'eventRace') linked = true;
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    const a = await expireOverdueSafetyTimer('timerRace', new Date());
    const b = await expireOverdueSafetyTimer('timerRace', new Date());

    assert.equal(activeClaimCalls, 2);
    assert.equal(recoveryClaimCalls, 1);
    assert.equal(eventCreateCalls, 1);
    assert.equal(notificationUpserts, 1);
    // Winner reconciles and links; second call sees already-linked timer and does nothing.
    assert.equal(a.reconciled, true);
    assert.equal(a.eventId, 'eventRace');
    assert.equal(b.expired, false);
    assert.equal(b.eventId, null);
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('stale recovery claim can be taken over and does not create duplicate event when existing event found', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const staleClaimedAt = new Date(Date.now() - 10 * 60 * 1000);
  const stuckTimer = {
    _id: 'timerStale',
    user: 'userStale',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
    recoveryClaimedAt: staleClaimedAt,
  };
  const existingEvent = { _id: 'eventStale', contacts: stuckTimer.contacts };
  let eventCreateCalls = 0;
  let claimFilter;
  const recoveryClaimToken = 'claim-token-stale-1';

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        claimFilter = filter;
        // Simulate Mongo allowing claim because recoveryClaimedAt is stale (matches $lte staleBefore).
        const staleBefore = filter.$or?.[1]?.recoveryClaimedAt?.$lte;
        const isStale = staleBefore instanceof Date && stuckTimer.recoveryClaimedAt <= staleBefore;
        return isStale ? { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken } : null;
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
      }
      return null;
    },
  });
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.findOne = () => ({ sort: async () => existingEvent });
  EmergencyEvent.create = async () => { eventCreateCalls += 1; return { _id: 'unexpected' }; };
  EmergencyNotification.find = () => ({
    sort: () => {
      const p = Promise.resolve([{ _id: 'n1' }]);
      p.select = async () => [{ _id: 'n1' }];
      return p;
    },
  });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, upsertedCount: 0 });
  SafetyTimer.updateOne = async () => ({ matchedCount: 1, modifiedCount: 1 });

  try {
    const result = await expireOverdueSafetyTimer('timerStale', new Date());

    assert.equal(result.reconciled, true);
    assert.equal(result.eventId, 'eventStale');
    assert.equal(eventCreateCalls, 0);
    assert.ok(claimFilter.$or.some((c) => c.recoveryClaimedAt === null));
    assert.ok(claimFilter.$or.some((c) => c.recoveryClaimedAt?.$lte instanceof Date));
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('createSimulatedNotifications creates simulated records (no real delivery)', async () => {
  const originalUpdateOne = EmergencyNotification.updateOne;
  const originalFind = EmergencyNotification.find;

  const upserts = [];
  EmergencyNotification.updateOne = async (filter, update, options) => {
    upserts.push({ filter, update, options });
    return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: 'n1' };
  };
  EmergencyNotification.find = () => ({
    sort: async () => [{
      _id: 'n1',
      event: { toString: () => 'event9' },
      contactPhone: '7777777777',
      status: 'simulated',
      provider: 'simulated',
      channel: 'sms',
    }],
  });

  try {
    const notifications = await createSimulatedNotifications({
      _id: 'event9',
      user: 'user9',
      contacts: [{ name: 'C', phone: '7777777777', relationship: 'friend' }],
    });

    assert.equal(notifications.length, 1);
    assert.equal(upserts.length, 1);
    assert.deepEqual(upserts[0].filter, { event: 'event9', contactPhone: '7777777777' });
    assert.equal(upserts[0].options.upsert, true);
    assert.equal(upserts[0].update.$setOnInsert.status, 'simulated');
    assert.equal(upserts[0].update.$setOnInsert.provider, 'simulated');
    assert.equal(upserts[0].update.$setOnInsert.channel, 'sms');
  } finally {
    EmergencyNotification.updateOne = originalUpdateOne;
    EmergencyNotification.find = originalFind;
  }
});

test('createSimulatedNotifications is idempotent on repeated calls and dedupes input contacts', async () => {
  const originalUpdateOne = EmergencyNotification.updateOne;
  const originalFind = EmergencyNotification.find;

  const upserts = [];
  EmergencyNotification.updateOne = async (filter, update) => {
    upserts.push({ filter, update });
    // Simulate: first insert creates, subsequent upserts find existing (no upsertedCount).
    return upserts.length === 1
      ? { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 }
      : { acknowledged: true, matchedCount: 1, modifiedCount: 0, upsertedCount: 0 };
  };
  EmergencyNotification.find = () => ({
    sort: async () => [{ _id: 'n1', event: 'event10', contactPhone: '7777777777', status: 'simulated' }],
  });

  try {
    const event = {
      _id: 'event10',
      user: 'user10',
      contacts: [
        { name: 'C', phone: '7777777777', relationship: 'friend' },
        { name: 'C duplicate', phone: '7777777777', relationship: 'friend' },
      ],
    };

    const first = await createSimulatedNotifications(event);
    const second = await createSimulatedNotifications(event);

    // Duplicate input contact is deduped (only one phone processed per call).
    assert.equal(upserts.length, 2); // one per call for the single unique phone
    assert.deepEqual(upserts[0].filter, { event: 'event10', contactPhone: '7777777777' });
    assert.deepEqual(upserts[1].filter, { event: 'event10', contactPhone: '7777777777' });
    assert.equal(first.length, 1);
    assert.equal(second.length, 1);
  } finally {
    EmergencyNotification.updateOne = originalUpdateOne;
    EmergencyNotification.find = originalFind;
  }
});

test('createSimulatedNotifications handles concurrent duplicate-key races safely', async () => {
  const originalUpdateOne = EmergencyNotification.updateOne;
  const originalFind = EmergencyNotification.find;

  EmergencyNotification.updateOne = async () => {
    const err = new Error('E11000 duplicate key error');
    err.code = 11000;
    throw err;
  };
  EmergencyNotification.find = () => ({
    sort: async () => [{ _id: 'n1', event: 'event11', contactPhone: '7777777777', status: 'simulated' }],
  });

  try {
    const notifications = await createSimulatedNotifications({
      _id: 'event11',
      user: 'user11',
      contacts: [{ name: 'C', phone: '7777777777', relationship: 'friend' }],
    });

    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].contactPhone, '7777777777');
  } finally {
    EmergencyNotification.updateOne = originalUpdateOne;
    EmergencyNotification.find = originalFind;
  }
});

test('logs actionable error when revert fails after emergency-event creation failure', async () => {

  const original = {
    find: SafetyTimer.find,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    updateOne: SafetyTimer.updateOne,
    create: EmergencyEvent.create,
    insertMany: EmergencyNotification.insertMany,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const timerDoc = {
    _id: 'timerRevertFail',
    user: 'userRF',
    isDuress: false,
    message: '',
    contacts: [{ name: 'C', phone: '7777777777', relationship: 'friend' }],
  };

  let insertManyCalled = false;
  const errorLogs = [];
  const originalStderrWrite = process.stderr.write;

  let findCalls = 0;
  SafetyTimer.find = () => ({ select() { return { limit: async () => { findCalls += 1; return findCalls === 1 ? [timerDoc] : []; } }; } });
  SafetyTimer.findOneAndUpdate = () => ({ select: async () => timerDoc });
  EmergencyEvent.create = async () => { throw new Error('event create failed'); };
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.insertMany = async () => { insertManyCalled = true; return []; };
  SafetyTimer.updateOne = async () => { throw new Error('revert write failed'); };
  process.stderr.write = (chunk) => {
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

    assert.equal(count, 0);
    assert.equal(insertManyCalled, false);
    const actionable = errorLogs.find((e) => e.message === 'Safety timer revert failed after event creation failure; timer may be stuck expired without an event');
    assert.ok(actionable, 'actionable revert-failure log should be emitted');
    assert.equal(actionable.timerId, 'timerRevertFail');
    assert.equal(actionable.userId, 'userRF');
    assert.match(String(actionable.action), /Do not blindly recreate/);
    assert.equal(actionable.eventCreationErrorMessage, 'event create failed');
    assert.equal(actionable.revertErrorMessage, 'revert write failed');
  } finally {
    process.stderr.write = originalStderrWrite;
    SafetyTimer.find = original.find;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.create;
    EmergencyNotification.insertMany = original.insertMany;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});


test('releaseRecoveryClaim clears claim only when timer id and token match (valid claimant)', async () => {
  const originalUpdateOne = SafetyTimer.updateOne;
  let seenFilter;
  let seenUpdate;
  SafetyTimer.updateOne = async (filter, update) => {
    seenFilter = filter;
    seenUpdate = update;
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    await releaseRecoveryClaim('timerOwn', 'token-abc');
    assert.deepEqual(seenFilter, { _id: 'timerOwn', recoveryClaimToken: 'token-abc' });
    assert.deepEqual(seenUpdate, { $set: { recoveryClaimedAt: null, recoveryClaimToken: null } });
  } finally {
    SafetyTimer.updateOne = originalUpdateOne;
  }
});

test('releaseRecoveryClaim does not clear a newer claimant token (stale claimant)', async () => {
  const originalUpdateOne = SafetyTimer.updateOne;
  let seenFilter;
  let seenUpdate;
  SafetyTimer.updateOne = async (filter, update) => {
    seenFilter = filter;
    seenUpdate = update;
    // Simulate token mismatch: newer claimant owns the lease now.
    return { matchedCount: 0, modifiedCount: 0 };
  };

  try {
    await releaseRecoveryClaim('timerRace', 'stale-token');
    assert.deepEqual(seenFilter, { _id: 'timerRace', recoveryClaimToken: 'stale-token' });
    assert.deepEqual(seenUpdate, { $set: { recoveryClaimedAt: null, recoveryClaimToken: null } });
  } finally {
    SafetyTimer.updateOne = originalUpdateOne;
  }
});

test('stale claimant cannot create recovery event after losing ownership', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerLost',
    user: 'userLost',
    isDuress: false,
    status: 'expired',
    message: 'late',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const staleToken = 'stale-token-lost';
  let eventCreateCalls = 0;
  const updateCalls = [];

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: staleToken };
      }
      return null;
    },
  });
  // Ownership verification fails (newer claimant took over / token changed).
  SafetyTimer.findOne = () => ({ select: async () => null });
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.findOne = () => ({ sort: async () => null });
  EmergencyEvent.create = async () => {
    eventCreateCalls += 1;
    return { _id: 'eventShouldNotExist', contacts: stuckTimer.contacts };
  };
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, upsertedCount: 0 });
  SafetyTimer.updateOne = async (filter, update) => {
    updateCalls.push({ filter, update });
    return { matchedCount: 0, modifiedCount: 0 };
  };

  try {
    const result = await expireOverdueSafetyTimer('timerLost', new Date());

    assert.equal(eventCreateCalls, 0);
    assert.equal(result.reconciled, false);
    assert.equal(result.eventId, null);
    // No link/outcome updates and no unconditional claim release.
    assert.equal(updateCalls.length, 0);
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('failed event-link update does not return successful reconciliation', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerLinkFail',
    user: 'userLF',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const recoveryClaimToken = 'claim-token-link-fail';
  let eventCreateCalls = 0;
  const releaseCalls = [];

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
      }
      return null;
    },
  });
  // After failed link, timer is still unlinked.
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.findOne = () => ({ sort: async () => null });
  EmergencyEvent.create = async () => {
    eventCreateCalls += 1;
    return { _id: 'eventLinkFail', contacts: stuckTimer.contacts };
  };
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });
  SafetyTimer.updateOne = async (filter, update) => {
    // Release call (conditional on token) - record it.
    if (filter?.recoveryClaimToken) {
      releaseCalls.push({ filter, update });
      return { matchedCount: 1, modifiedCount: 1 };
    }
    // Link/outcome persist fails with zero match.
    return { matchedCount: 0, modifiedCount: 0 };
  };

  try {
    const result = await expireOverdueSafetyTimer('timerLinkFail', new Date());

    assert.equal(eventCreateCalls, 1);
    assert.equal(result.reconciled, false);
    assert.notEqual(result.eventId, 'eventLinkFail');
    // Claim owner still releases its own token (safe; timer remains unlinked for retry).
    assert.equal(releaseCalls.length, 1);
    assert.equal(releaseCalls[0].filter.recoveryClaimToken, recoveryClaimToken);
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('already-linked matching event is handled safely when link update reports no match', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerAlreadyLinked',
    user: 'userAL',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const existingEvent = { _id: 'eventSame', contacts: stuckTimer.contacts };
  const recoveryClaimToken = 'claim-token-already-linked';
  let eventCreateCalls = 0;

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
      }
      return null;
    },
  });
  // Initial read sees unlinked timer; after failed link update, re-read sees same event already linked.
  let findByIdCalls = 0;
  SafetyTimer.findById = () => ({
    select: async () => {
      findByIdCalls += 1;
      return { ...stuckTimer, sosEvent: findByIdCalls >= 2 ? 'eventSame' : null };
    },
  });
  EmergencyEvent.findOne = () => ({ sort: async () => existingEvent });
  EmergencyEvent.create = async () => { eventCreateCalls += 1; return { _id: 'unexpected' }; };
  EmergencyNotification.find = () => ({
    sort: () => {
      const p = Promise.resolve([{ _id: 'n1', contactPhone: '9999999999' }]);
      p.select = async () => [{ _id: 'n1', contactPhone: '9999999999' }];
      return p;
    },
  });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, upsertedCount: 0 });
  SafetyTimer.updateOne = async (filter, update) => {
    // Release call is allowed.
    if (filter?.recoveryClaimToken) {
      return { matchedCount: 1, modifiedCount: 1 };
    }
    // Simulate zero-match link update.
    if (update?.$set?.sosEvent) {
      return { matchedCount: 0, modifiedCount: 0 };
    }
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    const result = await expireOverdueSafetyTimer('timerAlreadyLinked', new Date());

    assert.equal(result.reconciled, true);
    assert.equal(result.eventId, 'eventSame');
    assert.equal(eventCreateCalls, 0);
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});


test('EmergencyEvent schema declares optional sourceSafetyTimer with unique partial index', async () => {
  const sourcePath = EmergencyEvent.schema.path('sourceSafetyTimer');
  assert.ok(sourcePath, 'sourceSafetyTimer path should exist');
  assert.equal(sourcePath.instance, 'ObjectId');
  assert.equal(sourcePath.options.ref, 'SafetyTimer');
  assert.equal(sourcePath.options.default, undefined);

  const indexes = EmergencyEvent.schema.indexes();
  const match = indexes.find(([fields, options]) =>
    fields?.sourceSafetyTimer === 1 &&
    options?.unique === true &&
    options?.sparse !== true &&
    options?.partialFilterExpression?.sourceSafetyTimer?.$type === 'objectId'
  );
  assert.ok(match, 'unique partial sourceSafetyTimer index should exist');
  assert.equal(match[1].name, 'uniq_source_safety_timer');
});

test('recovery duplicate-key create conflict reuses existing event and links safely', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerDupKey',
    user: 'userDup',
    isDuress: false,
    status: 'expired',
    message: 'late',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const existingEvent = { _id: 'eventDupExisting', contacts: stuckTimer.contacts };
  const recoveryClaimToken = 'claim-dup-1';
  const updatePayloads = [];

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
      }
      return null;
    },
  });
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.create = async () => {
    const err = new Error('E11000 duplicate key error');
    err.code = 11000;
    err.keyPattern = { sourceSafetyTimer: 1 };
    err.keyValue = { sourceSafetyTimer: stuckTimer._id };
    throw err;
  };
  EmergencyEvent.findOne = (filter) => {
    if (filter?.sourceSafetyTimer === stuckTimer._id) {
      return { sort: async () => existingEvent };
    }
    return { sort: async () => null };
  };
  EmergencyNotification.find = () => ({ sort: async () => [{ _id: 'n1', event: 'eventDupExisting', contactPhone: '9999999999' }] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });
  SafetyTimer.updateOne = async (_filter, payload) => {
    updatePayloads.push(payload);
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    const result = await expireOverdueSafetyTimer('timerDupKey', new Date());

    assert.equal(result.reconciled, true);
    assert.equal(result.eventId, 'eventDupExisting');
    assert.ok(updatePayloads.some((p) => p?.$set?.sosEvent === 'eventDupExisting'));
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('duplicate-key recovery does not bypass ownership verification', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerDupOwner',
    user: 'userDupOwner',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const existingEvent = { _id: 'eventDupOther', contacts: stuckTimer.contacts };
  const staleToken = 'stale-dup-token';
  const updateCalls = [];

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: staleToken };
      }
      return null;
    },
  });
  // Ownership verification fails (newer claimant owns/linked timer).
  SafetyTimer.findOne = () => ({ select: async () => null });
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.create = async () => {
    const err = new Error('E11000 duplicate key error');
    err.code = 11000;
    err.keyPattern = { sourceSafetyTimer: 1 };
    err.keyValue = { sourceSafetyTimer: stuckTimer._id };
    throw err;
  };
  EmergencyEvent.findOne = (filter) => {
    if (filter?.sourceSafetyTimer === stuckTimer._id) {
      return { sort: async () => existingEvent };
    }
    return { sort: async () => null };
  };
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, upsertedCount: 0 });
  SafetyTimer.updateOne = async (filter, update) => {
    updateCalls.push({ filter, update });
    return { matchedCount: 0, modifiedCount: 0 };
  };

  try {
    const result = await expireOverdueSafetyTimer('timerDupOwner', new Date());

    assert.equal(result.reconciled, false);
    // Must not link reused event and must not release claim when ownership is lost.
    assert.equal(updateCalls.length, 0);
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('stale claimant cannot link reused duplicate-key event after losing token', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerDupLostLink',
    user: 'userDupLostLink',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const existingEvent = { _id: 'eventWinner', contacts: stuckTimer.contacts };
  const staleToken = 'stale-token-dup-link';
  const updateCalls = [];

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: staleToken };
      }
      return null;
    },
  });
  // Ownership check: first check before create passes, second (before finalize) fails.
  let ownershipChecks = 0;
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === staleToken) {
        ownershipChecks += 1;
        if (ownershipChecks === 1) {
          return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: staleToken, sosEvent: null };
        }
        return null; // lost lease before finalize
      }
      return null;
    },
  });
  // Initial lookup sees unlinked timer so reconciliation is attempted.
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.create = async () => {
    const err = new Error('E11000 duplicate key error');
    err.code = 11000;
    err.keyPattern = { sourceSafetyTimer: 1 };
    err.keyValue = { sourceSafetyTimer: stuckTimer._id };
    throw err;
  };
  EmergencyEvent.findOne = (filter) => {
    if (filter?.sourceSafetyTimer === stuckTimer._id) {
      return { sort: async () => existingEvent };
    }
    return { sort: async () => null };
  };
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, upsertedCount: 0 });
  SafetyTimer.updateOne = async (filter, update) => {
    updateCalls.push({ filter, update });
    return { matchedCount: 0, modifiedCount: 0 };
  };

  try {
    const result = await expireOverdueSafetyTimer('timerDupLostLink', new Date());

    assert.equal(result.reconciled, false);
    assert.ok(ownershipChecks >= 2);
    // No sosEvent link update and no token release should be attempted.
    assert.equal(updateCalls.length, 0);
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('duplicate-key recovery never overwrites an existing different sosEvent', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerDiffEvent',
    user: 'userDiff',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const reusedEvent = { _id: 'eventReused', contacts: stuckTimer.contacts };
  const recoveryClaimToken = 'claim-diff-event';
  const linkAttempts = [];

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
      }
      return null;
    },
  });
  // Initial lookup sees unlinked timer; post-link-failure reads show different event linked by winner.
  let findByIdCalls = 0;
  SafetyTimer.findById = () => ({
    select: async () => {
      findByIdCalls += 1;
      return { ...stuckTimer, sosEvent: findByIdCalls >= 2 ? 'eventOther' : null };
    },
  });
  EmergencyEvent.create = async () => {
    const err = new Error('E11000 duplicate key error');
    err.code = 11000;
    err.keyPattern = { sourceSafetyTimer: 1 };
    throw err;
  };
  EmergencyEvent.findOne = (filter) => {
    if (filter?.sourceSafetyTimer === stuckTimer._id) {
      return { sort: async () => reusedEvent };
    }
    return { sort: async () => null };
  };
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, upsertedCount: 0 });
  SafetyTimer.updateOne = async (filter, update) => {
    if (update?.$set?.sosEvent) {
      linkAttempts.push({ filter, update });
      // Real DB would reject because sosEvent is different; simulate no match.
      return { matchedCount: 0, modifiedCount: 0 };
    }
    if (filter?.recoveryClaimToken) {
      return { matchedCount: 1, modifiedCount: 1 };
    }
    return { matchedCount: 0, modifiedCount: 0 };
  };

  try {
    const result = await expireOverdueSafetyTimer('timerDiffEvent', new Date());

    assert.equal(result.reconciled, false);
    assert.notEqual(result.eventId, 'eventReused');
    assert.ok(linkAttempts.length >= 1);
    for (const attempt of linkAttempts) {
      // Guard only allows null or same-event link.
      assert.deepEqual(attempt.filter.$or, [{ sosEvent: null }, { sosEvent: 'eventReused' }]);
    }
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('normal emergency events without sourceSafetyTimer remain schema-supported (no explicit null)', async () => {
  const sourcePath = EmergencyEvent.schema.path('sourceSafetyTimer');
  assert.equal(sourcePath.options.default, undefined);
  assert.equal(sourcePath.isRequired, undefined);

  // No sourceSafetyTimer is set for a normal SOS-style event.
  const doc = new EmergencyEvent({
    user: '507f1f77bcf86cd799439011',
    status: 'active',
    message: 'Need help',
    contacts: [],
  });

  // Field should be absent/undefined, not explicitly stored as null.
  assert.equal(doc.sourceSafetyTimer, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(doc.toObject(), 'sourceSafetyTimer'), false);
});


test('two recovery attempts for same timer: first creates, second gets E11000 and reuses existing event', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerTwoAttempts',
    user: 'userTwo',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const createdEvent = { _id: 'eventFirst', contacts: stuckTimer.contacts };
  let eventCreateCalls = 0;
  let linkedEventId = null;
  const recoveryClaimToken = 'claim-two';

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        // For this mock, each attempt can claim when unlinked.
        if (!linkedEventId) {
          return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
        }
        return null;
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken && !linkedEventId) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
      }
      // second attempt: ownership still verifiable for reuse/link if still unlinked
      if (filter?.recoveryClaimToken === recoveryClaimToken && linkedEventId === 'eventFirst') {
        // timer already linked; ownership verification by token+sosEvent null should fail
        return null;
      }
      return null;
    },
  });
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: linkedEventId }) });
  EmergencyEvent.create = async () => {
    eventCreateCalls += 1;
    if (eventCreateCalls === 1) return createdEvent;
    const err = new Error('E11000 duplicate key error');
    err.code = 11000;
    err.keyPattern = { sourceSafetyTimer: 1 };
    err.keyValue = { sourceSafetyTimer: stuckTimer._id };
    throw err;
  };
  EmergencyEvent.findOne = (filter) => {
    if (filter?.sourceSafetyTimer === stuckTimer._id) {
      return { sort: async () => createdEvent };
    }
    // no existing by message/window
    return { sort: async () => null };
  };
  EmergencyNotification.find = () => ({ sort: async () => [{ _id: 'n1', event: 'eventFirst', contactPhone: '9999999999' }] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });
  SafetyTimer.updateOne = async (_filter, payload) => {
    if (payload?.$set?.sosEvent === 'eventFirst') linkedEventId = 'eventFirst';
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    const first = await expireOverdueSafetyTimer('timerTwoAttempts', new Date());
    assert.equal(first.reconciled, true);
    assert.equal(first.eventId, 'eventFirst');
    assert.equal(eventCreateCalls, 1);

    // Simulate a second recovery attempt that reaches create and gets duplicate-key.
    // Force it to look unlinked at claim/read time but create collides.
    linkedEventId = null;
    let secondClaimed = false;
    SafetyTimer.findOneAndUpdate = (filter) => ({
      select: async () => {
        if (filter?.status === 'active') return null;
        if (filter?.status === 'expired' && filter?.sosEvent === null) {
          secondClaimed = true;
          return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: 'claim-two-b', sosEvent: null };
        }
        return null;
      },
    });
    SafetyTimer.findOne = (filter) => ({
      select: async () => {
        if (filter?.recoveryClaimToken === 'claim-two-b') {
          // ownership remains valid for this mocked claimant; link update is idempotent/safe
          return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: 'claim-two-b', sosEvent: null };
        }
        return null;
      },
    });

    const second = await expireOverdueSafetyTimer('timerTwoAttempts', new Date());

    assert.equal(secondClaimed, true);
    assert.equal(eventCreateCalls, 2); // second attempt hit create and got E11000
    assert.equal(second.reconciled, true);
    assert.equal(second.eventId, 'eventFirst');
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});


test('recovery fills missing notification records when some contacts were already partially recorded', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerPartialNotif',
    user: 'userPN',
    isDuress: false,
    status: 'expired',
    message: 'late',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [
      { name: 'A', phone: '9999999999', relationship: 'friend' },
      { name: 'B', phone: '8888888888', relationship: 'family' },
    ],
    sosEvent: null,
  };
  const existingEvent = { _id: 'eventPartialNotif', contacts: stuckTimer.contacts };
  const claimToken1 = 'claim-partial-1';
  const claimToken2 = 'claim-partial-2';
  let claimCount = 0;
  let upsertAttempt = 0;
  const createdPhones = new Set();

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        claimCount += 1;
        const token = claimCount === 1 ? claimToken1 : claimToken2;
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: token, sosEvent: null };
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      const token = filter?.recoveryClaimToken;
      if (token === claimToken1 || token === claimToken2) {
        // ownership valid while unlinked
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: token, sosEvent: null };
      }
      return null;
    },
  });
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.findOne = () => ({ sort: async () => existingEvent });
  EmergencyEvent.create = async () => { throw new Error('should not create new event'); };

  EmergencyNotification.updateOne = async (filter) => {
    upsertAttempt += 1;
    const phone = filter.contactPhone;
    // Simulate partial failure: first recovery creates first contact then fails on second.
    if (claimCount === 1 && phone === '8888888888') {
      throw new Error('simulated notification write failure');
    }
    const wasCreated = !createdPhones.has(phone);
    createdPhones.add(phone);
    return {
      acknowledged: true,
      matchedCount: wasCreated ? 0 : 1,
      modifiedCount: 0,
      upsertedCount: wasCreated ? 1 : 0,
    };
  };
  EmergencyNotification.find = () => ({
    sort: async () => Array.from(createdPhones).map((phone, i) => ({
      _id: `n-${i}-${phone}`,
      event: 'eventPartialNotif',
      contactPhone: phone,
      status: 'simulated',
    })),
  });
  SafetyTimer.updateOne = async () => ({ matchedCount: 1, modifiedCount: 1 });

  try {
    // First recovery attempt: partial notification failure after first record created.
    const first = await expireOverdueSafetyTimer('timerPartialNotif', new Date());
    assert.equal(first.reconciled, true);
    assert.equal(first.eventId, 'eventPartialNotif');
    assert.equal(createdPhones.size, 1);
    assert.equal(createdPhones.has('9999999999'), true);

    // Retry recovery: should fill missing contact without duplicating existing one.
    const second = await expireOverdueSafetyTimer('timerPartialNotif', new Date());
    assert.equal(second.reconciled, true);
    assert.equal(second.eventId, 'eventPartialNotif');
    assert.equal(createdPhones.size, 2);
    assert.equal(createdPhones.has('9999999999'), true);
    assert.equal(createdPhones.has('8888888888'), true);

    // Each contact was upserted at least once; second contact needed retry.
    assert.ok(upsertAttempt >= 3); // 1st attempt: A ok + B fail; 2nd: A upsert + B upsert
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('expiry processing and recovery overlap do not duplicate or overwrite event link', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const baseTimer = {
    _id: 'timerOverlap',
    user: 'userOverlap',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const createdEvent = { _id: 'eventOverlap1', contacts: baseTimer.contacts };
  let eventCreateCalls = 0;
  let linkedEventId = null;
  let activeCasCalls = 0;
  const linkSetCalls = [];
  let releaseCreate;

  // Gate: delay first create so recovery path overlaps.
  let unblockCreate;
  const createGate = new Promise((resolve) => { unblockCreate = resolve; });

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      // Expiry path active->expired CAS
      if (filter?.status === 'active') {
        activeCasCalls += 1;
        if (activeCasCalls === 1) {
          return { ...baseTimer, status: 'expired', recoveryClaimToken: null };
        }
        return null;
      }
      // Recovery claim
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...baseTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: 'claim-overlap', sosEvent: null };
      }
      return null;
    },
  });

  SafetyTimer.findById = () => ({
    select: async () => ({ ...baseTimer, sosEvent: linkedEventId }),
  });

  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === 'claim-overlap') {
        return { ...baseTimer, recoveryClaimedAt: new Date(), recoveryClaimToken: 'claim-overlap', sosEvent: linkedEventId };
      }
      return null;
    },
  });

  EmergencyEvent.create = async (doc) => {
    eventCreateCalls += 1;
    if (eventCreateCalls === 1) {
      // Hold first create so the other path runs concurrently.
      await createGate;
      return createdEvent;
    }
    const err = new Error('E11000 duplicate key error');
    err.code = 11000;
    err.keyPattern = { sourceSafetyTimer: 1 };
    err.keyValue = { sourceSafetyTimer: baseTimer._id };
    throw err;
  };

  EmergencyEvent.findOne = (filter) => {
    if (filter?.sourceSafetyTimer === baseTimer._id) {
      return { sort: async () => createdEvent };
    }
    // window/message lookup: no match
    return { sort: async () => null };
  };

  EmergencyNotification.find = () => ({ sort: async () => [{ _id: 'n1', event: createdEvent._id, contactPhone: '9999999999' }] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });

  SafetyTimer.updateOne = async (filter, update) => {
    if (update?.$set?.sosEvent) {
      linkSetCalls.push({ filter, eventId: update.$set.sosEvent });
      // Only allow linking to null-or-same event; first linker wins, same event is idempotent.
      const allowed = Array.isArray(filter?.$or)
        && filter.$or.some((c) => c.sosEvent === null || String(c.sosEvent) === String(createdEvent._id));
      if (allowed && (!linkedEventId || String(linkedEventId) === String(update.$set.sosEvent))) {
        linkedEventId = String(update.$set.sosEvent);
        return { matchedCount: 1, modifiedCount: 1 };
      }
      return { matchedCount: 0, modifiedCount: 0 };
    }
    // claim release / other updates
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    // Start expiry-path processing (wins active CAS).
    const expiryPromise = expireOverdueSafetyTimer('timerOverlap', new Date());

    // Ensure first create started, then run recovery-path concurrently.
    // (recovery path: active CAS fails, timer found expired+unlinked => reconcile)
    const recoveryPromise = (async () => {
      // yield to let expiry path reach create
      await Promise.resolve();
      await Promise.resolve();
      // Now unblock create after recovery has had a chance to start.
      // Start recovery; it will hit duplicate key once first create resolves.
      const p = expireOverdueSafetyTimer('timerOverlap', new Date());
      // Let recovery progress until it blocks/advances, then release the first create.
      await Promise.resolve();
      unblockCreate();
      return p;
    })();

    const [expiryResult, recoveryResult] = await Promise.all([expiryPromise, recoveryPromise]);

    // Exactly one create succeeded; duplicate attempt got E11000 and reused.
    assert.equal(eventCreateCalls, 2);
    assert.equal(linkedEventId, 'eventOverlap1');

    // No link update attempted a different event id.
    assert.ok(linkSetCalls.length >= 1);
    for (const call of linkSetCalls) {
      assert.equal(String(call.eventId), 'eventOverlap1');
      assert.deepEqual(call.filter.$or, [{ sosEvent: null }, { sosEvent: 'eventOverlap1' }]);
    }

    // Both paths resolved without duplicating/overwriting.
    const reconciledOrExpired = [expiryResult, recoveryResult].filter((r) => r?.expired || r?.reconciled);
    assert.ok(reconciledOrExpired.length >= 1);
    for (const r of [expiryResult, recoveryResult]) {
      if (r?.eventId) assert.equal(String(r.eventId), 'eventOverlap1');
    }
  } finally {
    unblockCreate?.();
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});

test('unrelated E11000 duplicate-key error is not treated as sourceSafetyTimer reuse', async () => {
  const original = {
    findOne: SafetyTimer.findOne,
    findOneAndUpdate: SafetyTimer.findOneAndUpdate,
    findById: SafetyTimer.findById,
    updateOne: SafetyTimer.updateOne,
    eventCreate: EmergencyEvent.create,
    eventFindOne: EmergencyEvent.findOne,
    notificationFind: EmergencyNotification.find,
    notificationUpdateOne: EmergencyNotification.updateOne,
  };

  const expiredAt = new Date('2026-04-06T10:06:45.000Z');
  const stuckTimer = {
    _id: 'timerUnrelatedDup',
    user: 'userUnrelatedDup',
    isDuress: false,
    status: 'expired',
    message: '',
    expiredAt,
    expiresAt: expiredAt,
    contacts: [{ name: 'A', phone: '9999999999', relationship: 'friend' }],
    sosEvent: null,
  };
  const recoveryClaimToken = 'claim-unrelated-dup';
  let eventCreateCalls = 0;
  const sourceTimerReuseLookups = [];
  const updateCalls = [];

  SafetyTimer.findOneAndUpdate = (filter) => ({
    select: async () => {
      if (filter?.status === 'active') return null;
      if (filter?.status === 'expired' && filter?.sosEvent === null) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken };
      }
      return null;
    },
  });
  SafetyTimer.findOne = (filter) => ({
    select: async () => {
      if (filter?.recoveryClaimToken === recoveryClaimToken) {
        return { ...stuckTimer, recoveryClaimedAt: new Date(), recoveryClaimToken, sosEvent: null };
      }
      return null;
    },
  });
  SafetyTimer.findById = () => ({ select: async () => ({ ...stuckTimer, sosEvent: null }) });
  EmergencyEvent.create = async () => {
    eventCreateCalls += 1;
    const err = new Error('E11000 duplicate key error dup key: { someOtherField: "x" }');
    err.code = 11000;
    err.keyPattern = { someOtherField: 1 };
    err.keyValue = { someOtherField: 'x' };
    throw err;
  };
  EmergencyEvent.findOne = (filter) => {
    if (filter && Object.prototype.hasOwnProperty.call(filter, 'sourceSafetyTimer')) {
      sourceTimerReuseLookups.push(filter);
      return { sort: async () => ({ _id: 'shouldNotBeReused' }) };
    }
    // no existing event by message/window lookup
    return { sort: async () => null };
  };
  EmergencyNotification.find = () => ({ sort: async () => [] });
  EmergencyNotification.updateOne = async () => ({ acknowledged: true, upsertedCount: 0 });
  SafetyTimer.updateOne = async (filter, update) => {
    updateCalls.push({ filter, update });
    return { matchedCount: 1, modifiedCount: 1 };
  };

  try {
    const result = await expireOverdueSafetyTimer('timerUnrelatedDup', new Date());

    assert.equal(eventCreateCalls, 1);
    assert.equal(sourceTimerReuseLookups.length, 0);
    assert.equal(result.reconciled, false);
    // No sosEvent link update should happen for unrelated create error.
    assert.equal(updateCalls.some((c) => c.update?.$set?.sosEvent), false);
  } finally {
    SafetyTimer.findOne = original.findOne;
    SafetyTimer.findOneAndUpdate = original.findOneAndUpdate;
    SafetyTimer.findById = original.findById;
    SafetyTimer.updateOne = original.updateOne;
    EmergencyEvent.create = original.eventCreate;
    EmergencyEvent.findOne = original.eventFindOne;
    EmergencyNotification.find = original.notificationFind;
    if (original.notificationUpdateOne !== undefined) EmergencyNotification.updateOne = original.notificationUpdateOne;
  }
});
