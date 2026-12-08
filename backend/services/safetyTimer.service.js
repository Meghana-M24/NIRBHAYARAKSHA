import crypto from 'node:crypto';
import SafetyTimer from '../models/SafetyTimer.js';
import EmergencyEvent from '../models/EmergencyEvent.js';
import EmergencyNotification from '../models/EmergencyNotification.js';
import { createSimulatedNotifications } from './notification.service.js';
import { logError, logger } from '../utils/logger.js';

const SWEEP_INTERVAL_MS = 15 * 1000;
const MAX_TIMERS_PER_SWEEP = 100;
const EVENT_MATCH_WINDOW_MS = 5 * 60 * 1000;
const LINK_PERSIST_ATTEMPTS = 2;
const RECOVERY_CLAIM_STALE_MS = 2 * 60 * 1000;

function buildExpiredMessage(message) {
  const note =
    typeof message === 'string' ? message.trim() : '';

  const base = 'Safety timer expired';

  return note
    ? `${base}: ${note}`.slice(0, 500)
    : base;
}

function getTimerExpiryReference(timer) {
  if (timer?.expiredAt instanceof Date) return timer.expiredAt;
  if (timer?.expiresAt instanceof Date) return timer.expiresAt;
  const parsed = new Date(timer?.expiredAt ?? timer?.expiresAt ?? Date.now());
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

async function findExistingEventForTimer(timer) {
  const reference = getTimerExpiryReference(timer);
  const windowStart = new Date(reference.getTime() - EVENT_MATCH_WINDOW_MS);
  const windowEnd = new Date(reference.getTime() + EVENT_MATCH_WINDOW_MS);
  const message = buildExpiredMessage(timer?.message);

  return EmergencyEvent.findOne({
    user: timer.user,
    message,
    triggeredAt: { $gte: windowStart, $lte: windowEnd },
  }).sort({ createdAt: -1 });
}

export async function persistEventLink(timerId, eventId) {
  let lastError = null;

  for (let attempt = 1; attempt <= LINK_PERSIST_ATTEMPTS; attempt += 1) {
    try {
      const result = await SafetyTimer.updateOne(
        { _id: timerId, $or: [{ sosEvent: null }, { sosEvent: eventId }] },
        { $set: { sosEvent: eventId } }
      );

      const matchedCount =
        typeof result?.matchedCount === 'number' ? result.matchedCount : 0;

      if (matchedCount !== 1) {
        logger.error('Safety timer event-link persistence matched no eligible timer', {
          timerId: String(timerId),
          eventId: String(eventId),
          attempt,
          maxAttempts: LINK_PERSIST_ATTEMPTS,
          matchedCount,
          modifiedCount: typeof result?.modifiedCount === 'number' ? result.modifiedCount : null,
          action: 'Do not treat as success; timer may be missing or already linked to a different event.',
        });
        return {
          ok: false,
          result,
          attempts: attempt,
          reason: 'not_matched',
          error: new Error('Safety timer event link update matched no eligible timer'),
        };
      }

      return { ok: true, result, attempts: attempt };
    } catch (error) {
      lastError = error;
      logger.error('Safety timer event-link persistence failed', {
        timerId: String(timerId),
        eventId: String(eventId),
        attempt,
        maxAttempts: LINK_PERSIST_ATTEMPTS,
        errorName: error?.name,
        errorMessage: error?.message,
      });
    }
  }

  return { ok: false, error: lastError, reason: 'error' };
}

async function persistNotificationOutcome(timerId, eventId, outcome) {
  try {
    const result = await SafetyTimer.updateOne(
      { _id: timerId, $or: [{ sosEvent: null }, { sosEvent: eventId }] },
      {
        $set: {
          sosEvent: eventId,
          notificationStatus: outcome.notificationStatus,
          notificationCount: outcome.notificationCount,
          notificationError: outcome.notificationError,
        },
      }
    );

    const matchedCount =
      typeof result?.matchedCount === 'number' ? result.matchedCount : 0;

    if (matchedCount !== 1) {
      logger.error('Safety timer expiry outcome persistence matched no eligible timer', {
        timerId: String(timerId),
        eventId: String(eventId),
        notificationStatus: outcome.notificationStatus,
        notificationCount: outcome.notificationCount,
        matchedCount,
        modifiedCount: typeof result?.modifiedCount === 'number' ? result.modifiedCount : null,
        outcomePersisted: false,
      });
      return { ok: false, reason: 'not_matched', result };
    }

    return { ok: true, result };
  } catch (error) {
    logger.error('Safety timer expiry outcome persistence failed', {
      timerId: String(timerId),
      eventId: String(eventId),
      notificationStatus: outcome.notificationStatus,
      notificationCount: outcome.notificationCount,
      notificationRecorded: outcome.notificationStatus === 'simulated',
      outcomePersisted: false,
      errorName: error?.name,
      errorMessage: error?.message,
    });
    return { ok: false, error, reason: 'error' };
  }
}

async function createOrReuseNotifications(event) {
  const notifications = await createSimulatedNotifications(event);
  const notificationCount = Array.isArray(notifications)
    ? notifications.length
    : 0;

  return {
    notificationStatus:
      notificationCount > 0 ? 'simulated' : 'not_applicable',
    notificationCount,
    notificationError: null,
  };
}

async function resolveNotificationOutcome(timer, event) {
  try {
    return await createOrReuseNotifications(event);
  } catch (error) {
    const notificationError =
      typeof error?.message === 'string' && error.message
        ? error.message.slice(0, 500)
        : 'Notification record creation failed';

    logger.error('Safety timer notification record creation failed', {
      timerId: String(timer._id),
      eventId: String(event._id),
      contacts: Array.isArray(event?.contacts) ? event.contacts.length : 0,
      errorName: error?.name,
      errorMessage: error?.message,
    });

    return {
      notificationStatus: 'failed',
      notificationCount: 0,
      notificationError,
    };
  }
}

async function reconcileNotificationOutcomeForLinkedEvent(timer, event) {
  // Always attempt idempotent upsert so partially-missing notification records
  // are filled in. Existing records are preserved by $setOnInsert + unique index.
  const outcome = await resolveNotificationOutcome(timer, event);
  const persistResult = await persistNotificationOutcome(timer._id, event._id, outcome);

  if (!persistResult?.ok) {
    logger.error('Safety timer reconciliation notification outcome was not persisted', {
      timerId: String(timer._id),
      eventId: String(event._id),
      notificationStatus: outcome.notificationStatus,
      notificationCount: outcome.notificationCount,
      action: 'Notification records may exist; outcome persistence should be retried.',
    });
  }

  return outcome;
}

async function readTimerLinkState(timerId) {
  return SafetyTimer.findById(timerId).select('_id sosEvent status');
}

async function finalizeExpiredTimer(timer, event, source) {
  const linkResult = await persistEventLink(timer._id, event._id);
  let linkedEventId = String(event._id);
  let linkPersisted = linkResult.ok;
  let alreadyLinkedToDifferentEvent = false;

  if (!linkResult.ok) {
    const latest = await readTimerLinkState(timer._id);
    const latestSosEvent = latest?.sosEvent ? String(latest.sosEvent) : null;

    if (latestSosEvent && latestSosEvent === String(event._id)) {
      linkPersisted = true;
    } else if (latestSosEvent) {
      alreadyLinkedToDifferentEvent = true;
      linkedEventId = latestSosEvent;
      logger.error('Safety timer event link failed because timer is already linked to a different event', {
        timerId: String(timer._id),
        attemptedEventId: String(event._id),
        existingEventId: latestSosEvent,
        source,
      });
    } else {
      logger.error('Safety timer event link could not be persisted; timer remains unlinked', {
        timerId: String(timer._id),
        eventId: String(event._id),
        source,
        action: 'Timer remains eligible for later reconciliation; do not report successful reconciliation.',
        errorMessage: linkResult.error?.message,
      });
    }
  }

  if (!linkPersisted) {
    return {
      expired: false,
      eventId: alreadyLinkedToDifferentEvent ? linkedEventId : null,
      linkPersisted: false,
      outcomePersisted: false,
      alreadyLinkedToDifferentEvent,
    };
  }

  const outcome = await resolveNotificationOutcome(timer, event);
  const outcomePersist = await persistNotificationOutcome(timer._id, event._id, outcome);

  logger.info('safety timer expired', {
    timerId: String(timer._id),
    eventId: String(event._id),
    contacts: Array.isArray(event?.contacts) ? event.contacts.length : 0,
    notificationStatus: outcome.notificationStatus,
    notificationCount: outcome.notificationCount,
    notificationRecorded: outcome.notificationStatus === 'simulated',
    outcomePersisted: outcomePersist.ok,
    eventLinkPersisted: linkPersisted,
    source,
  });

  return {
    expired: true,
    eventId: String(event._id),
    linkPersisted,
    outcomePersisted: outcomePersist.ok,
  };
}

function isSourceSafetyTimerDuplicateKeyError(error) {
  if (error?.code !== 11000) return false;
  // Prefer structured key metadata when available.
  if (error?.keyPattern?.sourceSafetyTimer === 1) return true;
  if (Object.prototype.hasOwnProperty.call(error?.keyValue || {}, 'sourceSafetyTimer')) return true;
  // Fallback to index name only (specific). Do not match generic "sourceSafetyTimer" text.
  const msg = typeof error?.message === 'string' ? error.message : '';
  return msg.includes('uniq_source_safety_timer');
}

async function createEventForTimer(timer) {
  return EmergencyEvent.create({
    user: timer.user,
    sourceSafetyTimer: timer._id,
    status: 'active',
    isDuress: timer.isDuress,
    location: null,
    message: buildExpiredMessage(timer.message),
    contacts: (timer.contacts || []).map((contact) => ({
      name: contact.name,
      phone: contact.phone,
      relationship: contact.relationship,
    })),
    triggeredAt: getTimerExpiryReference(timer),
  });
}

async function createOrReuseEventForTimer(timer, source) {
  try {
    const event = await createEventForTimer(timer);
    return { event, created: true, reused: false };
  } catch (error) {
    if (!isSourceSafetyTimerDuplicateKeyError(error)) {
      throw error;
    }

    const existing = await EmergencyEvent.findOne({ sourceSafetyTimer: timer._id }).sort({ createdAt: -1 });
    if (existing) {
      logger.warn('Safety timer recovery reused existing emergency event after duplicate-key conflict', {
        timerId: String(timer._id),
        eventId: String(existing._id),
        source,
        action: 'Duplicate sourceSafetyTimer detected; reused existing event instead of creating another.',
      });
      return { event: existing, created: false, reused: true };
    }

    // Extremely unlikely: duplicate key reported but event not visible/readable.
    logger.error('Safety timer event create hit duplicate sourceSafetyTimer but existing event was not found', {
      timerId: String(timer._id),
      source,
      errorName: error?.name,
      errorMessage: error?.message,
    });
    throw error;
  }
}

async function processExpiredTimer(timer) {
  let event;

  try {
    const result = await createOrReuseEventForTimer(timer, 'expiry');
    event = result.event;
  } catch (error) {
    logError('Safety timer event creation error', error);

    try {
      const revertResult = await SafetyTimer.updateOne(
        {
          _id: timer._id,
          status: 'expired',
          sosEvent: null,
        },
        {
          $set: {
            status: 'active',
            expiredAt: null,
          },
        }
      );

      if (!revertResult?.modifiedCount) {
        logger.error('Safety timer revert did not modify timer after event creation failure', {
          timerId: String(timer._id),
          userId: String(timer.user),
          action: 'Inspect timer state; timer may be stuck expired without an event.',
          eventCreationErrorMessage: error?.message,
        });
      }
    } catch (revertError) {
      logger.error('Safety timer revert failed after event creation failure; timer may be stuck expired without an event', {
        timerId: String(timer._id),
        userId: String(timer.user),
        action: 'Manual/operator reconciliation required. Do not blindly recreate event without checking for an existing matching event.',
        eventCreationErrorName: error?.name,
        eventCreationErrorMessage: error?.message,
        revertErrorName: revertError?.name,
        revertErrorMessage: revertError?.message,
      });
      logError('Safety timer revert error', revertError);
    }

    return { expired: false, eventId: null };
  }

  return finalizeExpiredTimer(timer, event, 'expiry');
}

function createRecoveryClaimToken() {
  return crypto.randomUUID();
}

async function claimStuckTimerForRecovery(timerId, now = new Date()) {
  const staleBefore = new Date(now.getTime() - RECOVERY_CLAIM_STALE_MS);
  const recoveryClaimToken = createRecoveryClaimToken();

  return SafetyTimer.findOneAndUpdate(
    {
      _id: timerId,
      status: 'expired',
      sosEvent: null,
      $or: [
        { recoveryClaimedAt: null },
        { recoveryClaimedAt: { $lte: staleBefore } },
      ],
    },
    {
      $set: { recoveryClaimedAt: now, recoveryClaimToken },
    },
    { returnDocument: 'after' }
  ).select('+isDuress');
}

export async function releaseRecoveryClaim(timerId, recoveryClaimToken) {
  if (!recoveryClaimToken) return;

  try {
    const result = await SafetyTimer.updateOne(
      { _id: timerId, recoveryClaimToken },
      { $set: { recoveryClaimedAt: null, recoveryClaimToken: null } }
    );

    const matchedCount = typeof result?.matchedCount === 'number' ? result.matchedCount : 0;
    if (matchedCount !== 1) {
      logger.warn('Safety timer recovery claim release skipped (token no longer owns claim)', {
        timerId: String(timerId),
        matchedCount,
      });
    }
  } catch (error) {
    logger.error('Safety timer recovery claim release failed', {
      timerId: String(timerId),
      errorName: error?.name,
      errorMessage: error?.message,
    });
  }
}

async function verifyRecoveryClaimOwnership(timerId, recoveryClaimToken) {
  if (!recoveryClaimToken) return null;

  return SafetyTimer.findOne({
    _id: timerId,
    status: 'expired',
    sosEvent: null,
    recoveryClaimToken,
  }).select('+isDuress');
}

async function reconcileStuckExpiredTimer(timer, now = new Date()) {
  if (!timer || timer.status !== 'expired' || timer.sosEvent) {
    return { reconciled: false, eventId: null };
  }

  const claimed = await claimStuckTimerForRecovery(timer._id, now);
  if (!claimed) {
    const latest = await SafetyTimer.findById(timer._id).select('_id sosEvent status');
    if (latest?.sosEvent) {
      return {
        reconciled: true,
        eventId: String(latest.sosEvent),
        created: false,
        claimed: false,
      };
    }

    return { reconciled: false, eventId: null, claimed: false };
  }

  const claimToken = claimed.recoveryClaimToken;
  let ownershipLost = false;

  try {
    const existingEvent = await findExistingEventForTimer(claimed);

    if (existingEvent) {
      logger.warn('Reconciling expired safety timer by linking existing emergency event', {
        timerId: String(claimed._id),
        eventId: String(existingEvent._id),
        userId: String(claimed.user),
        action: 'Reusing existing emergency event; no new event created.',
      });

      const ownerBeforeLink = await verifyRecoveryClaimOwnership(claimed._id, claimToken);
      if (!ownerBeforeLink) {
        ownershipLost = true;
        logger.warn('Safety timer recovery ownership lost before linking existing event; aborting', {
          timerId: String(claimed._id),
          eventId: String(existingEvent._id),
        });
        return { reconciled: false, eventId: null, created: false, claimed: true, ownershipLost: true };
      }

      const linkResult = await persistEventLink(claimed._id, existingEvent._id);
      if (!linkResult.ok) {
        const latest = await readTimerLinkState(claimed._id);
        const latestSosEvent = latest?.sosEvent ? String(latest.sosEvent) : null;
        if (latestSosEvent === String(existingEvent._id)) {
          await reconcileNotificationOutcomeForLinkedEvent(claimed, existingEvent);
          return { reconciled: true, eventId: String(existingEvent._id), created: false, claimed: true };
        }
        return { reconciled: false, eventId: latestSosEvent, created: false, claimed: true };
      }

      await reconcileNotificationOutcomeForLinkedEvent(claimed, existingEvent);
      return { reconciled: true, eventId: String(existingEvent._id), created: false, claimed: true };
    }

    // Re-check before creating to reduce duplicate-event risk during edge cases.
    const recheckedEvent = await findExistingEventForTimer(claimed);
    if (recheckedEvent) {
      logger.warn('Reconciling expired safety timer by linking existing emergency event found on recheck', {
        timerId: String(claimed._id),
        eventId: String(recheckedEvent._id),
        userId: String(claimed.user),
        action: 'Reusing existing emergency event; no new event created.',
      });

      const ownerBeforeLink = await verifyRecoveryClaimOwnership(claimed._id, claimToken);
      if (!ownerBeforeLink) {
        ownershipLost = true;
        logger.warn('Safety timer recovery ownership lost before linking rechecked event; aborting', {
          timerId: String(claimed._id),
          eventId: String(recheckedEvent._id),
        });
        return { reconciled: false, eventId: null, created: false, claimed: true, ownershipLost: true };
      }

      const linkResult = await persistEventLink(claimed._id, recheckedEvent._id);
      if (!linkResult.ok) {
        const latest = await readTimerLinkState(claimed._id);
        const latestSosEvent = latest?.sosEvent ? String(latest.sosEvent) : null;
        if (latestSosEvent === String(recheckedEvent._id)) {
          await reconcileNotificationOutcomeForLinkedEvent(claimed, recheckedEvent);
          return { reconciled: true, eventId: String(recheckedEvent._id), created: false, claimed: true };
        }
        return { reconciled: false, eventId: latestSosEvent, created: false, claimed: true };
      }

      await reconcileNotificationOutcomeForLinkedEvent(claimed, recheckedEvent);
      return { reconciled: true, eventId: String(recheckedEvent._id), created: false, claimed: true };
    }

    const ownerBeforeCreate = await verifyRecoveryClaimOwnership(claimed._id, claimToken);
    if (!ownerBeforeCreate) {
      ownershipLost = true;
      logger.warn('Safety timer recovery ownership lost before creating recovery event; aborting', {
        timerId: String(claimed._id),
        userId: String(claimed.user),
      });
      return { reconciled: false, eventId: null, created: false, claimed: true, ownershipLost: true };
    }

    logger.error('Expired safety timer has no linked emergency event; creating recovery event after no-match lookup', {
      timerId: String(claimed._id),
      userId: String(claimed.user),
      expiredAt: claimed.expiredAt,
      action: 'Checked for existing matching event by user/message/time window; none found. Creating a single recovery event.',
    });

    const { event, created, reused } = await createOrReuseEventForTimer(claimed, 'reconciliation');

    const ownerBeforeFinalize = await verifyRecoveryClaimOwnership(claimed._id, claimToken);
    if (!ownerBeforeFinalize) {
      ownershipLost = true;
      logger.error('Safety timer recovery ownership lost before finalizing recovery event; aborting without linking', {
        timerId: String(claimed._id),
        eventId: String(event._id),
        userId: String(claimed.user),
        action: reused
          ? 'Duplicate-key recovery reused an existing event but ownership was lost; do not link or overwrite. Manual inspection required.'
          : 'Recovery event was created but ownership was lost; do not link or overwrite. Manual inspection required.',
      });
      return { reconciled: false, eventId: String(event._id), created, claimed: true, ownershipLost: true, reused };
    }

    const finalized = await finalizeExpiredTimer(claimed, event, 'reconciliation');
    if (!finalized?.linkPersisted) {
      const latest = await readTimerLinkState(claimed._id);
      const latestSosEvent = latest?.sosEvent ? String(latest.sosEvent) : null;
      if (latestSosEvent === String(event._id)) {
        return { reconciled: true, eventId: String(event._id), created, claimed: true, reused };
      }
      return {
        reconciled: false,
        eventId: latestSosEvent,
        created,
        claimed: true,
        linkPersisted: false,
        reused,
      };
    }

    return { reconciled: true, eventId: String(event._id), created, claimed: true, reused };
  } catch (error) {
    logger.error('Safety timer reconciliation could not create recovery event', {
      timerId: String(timer._id),
      userId: String(timer.user),
      action: 'No matching event found and recovery event creation failed; manual inspection required.',
      errorName: error?.name,
      errorMessage: error?.message,
    });
    return { reconciled: false, eventId: null, error: error?.message, claimed: true };
  } finally {
    // Release claim only if this process still owns the token. Never clear a newer claimant's lease.
    if (!ownershipLost && claimToken) {
      await releaseRecoveryClaim(timer._id, claimToken);
    }
  }
}

export async function expireOverdueSafetyTimer(timerId, now = new Date()) {
  const timer = await SafetyTimer.findOneAndUpdate(
    {
      _id: timerId,
      status: 'active',
      expiresAt: { $lte: now },
    },
    {
      $set: {
        status: 'expired',
        expiredAt: now,
      },
    },
    { returnDocument: 'after' }
  ).select('+isDuress');

  if (!timer) {
    const existing = await SafetyTimer.findById(timerId).select('+isDuress');
    if (existing?.status === 'expired' && !existing.sosEvent) {
      const result = await reconcileStuckExpiredTimer(existing, now);
      return {
        expired: Boolean(result.reconciled),
        eventId: result.eventId ?? null,
        reconciled: Boolean(result.reconciled),
      };
    }
    return { expired: false, eventId: null };
  }

  return processExpiredTimer(timer);
}

export async function expireDueSafetyTimers() {
  const now = new Date();

  const dueTimers = await SafetyTimer.find({
    status: 'active',
    expiresAt: { $lte: now },
  })
    .select('_id')
    .limit(MAX_TIMERS_PER_SWEEP);

  const staleBefore = new Date(now.getTime() - RECOVERY_CLAIM_STALE_MS);
  const stuckTimers = await SafetyTimer.find({
    status: 'expired',
    sosEvent: null,
    expiredAt: { $ne: null },
    $or: [
      { recoveryClaimedAt: null },
      { recoveryClaimedAt: { $lte: staleBefore } },
    ],
  })
    .select('_id')
    .limit(MAX_TIMERS_PER_SWEEP);

  let expiredCount = 0;

  for (const dueTimer of dueTimers) {
    const result = await expireOverdueSafetyTimer(dueTimer._id, now);

    if (result.expired) {
      expiredCount += 1;
    }
  }

  for (const stuckTimer of stuckTimers) {
    try {
      await expireOverdueSafetyTimer(stuckTimer._id, now);
    } catch (error) {
      logger.error('Safety timer reconciliation failed for stuck expired timer', {
        timerId: String(stuckTimer._id),
        errorName: error?.name,
        errorMessage: error?.message,
      });
    }
  }

  return expiredCount;
}

export async function startSafetyTimerWorker() {
  await SafetyTimer.init();

  let sweepRunning = false;

  async function runSweep() {
    if (sweepRunning) {
      return;
    }

    sweepRunning = true;

    try {
      await expireDueSafetyTimers();
    } catch (error) {
      logError('Safety timer sweep error', error);
    } finally {
      sweepRunning = false;
    }
  }

  await runSweep();

  const interval = setInterval(() => {
    runSweep();
  }, SWEEP_INTERVAL_MS);

  interval.unref?.();

  return interval;
}
