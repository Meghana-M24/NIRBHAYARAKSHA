import {
  askGemini,
  isGeminiConfigured,
} from './gemini.service.js';
import { logError, logger } from '../utils/logger.js';

const MAX_MESSAGE_LENGTH = 1000;
const MAX_HISTORY_MESSAGES = 10;
const MAX_HISTORY_MESSAGE_LENGTH = 2000;
const HISTORY_ROLES = new Set(['user', 'assistant']);

function parseHistory(value) {
  if (value === undefined) {
    return { history: [] };
  }

  if (!Array.isArray(value)) {
    return { error: 'History must be an array' };
  }

  if (value.length > MAX_HISTORY_MESSAGES) {
    return {
      error: `History must contain at most ${MAX_HISTORY_MESSAGES} messages`,
    };
  }

  const history = [];

  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { error: 'History entries must be objects' };
    }

    if (!HISTORY_ROLES.has(entry.role)) {
      return { error: 'History roles must be user or assistant' };
    }

    if (typeof entry.text !== 'string') {
      return { error: 'History text must be a string' };
    }

    const text = entry.text.trim();

    if (!text) {
      return { error: 'History messages cannot be empty' };
    }

    if (text.length > MAX_HISTORY_MESSAGE_LENGTH) {
      return {
        error: `History messages must be at most ${MAX_HISTORY_MESSAGE_LENGTH} characters`,
      };
    }

    history.push({ role: entry.role, text });
  }

  return { history };
}

export async function postAssistantMessage(req, res) {
  const body = req.body ?? {};
  const message =
    typeof body.message === 'string' ? body.message.trim() : '';

  if (!message) {
    return res.status(400).json({
      success: false,
      message: 'Message is required',
    });
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      success: false,
      message: `Message must be at most ${MAX_MESSAGE_LENGTH} characters`,
    });
  }

  const parsedHistory = parseHistory(body.history);

  if (parsedHistory.error) {
    return res.status(400).json({
      success: false,
      message: parsedHistory.error,
    });
  }

  if (!isGeminiConfigured()) {
    return res.status(503).json({
      success: false,
      message: 'AI assistant is not configured on this server',
    });
  }

  try {
    const reply = await askGemini(message, parsedHistory.history, {
      requestId: req?.id,
    });

    return res.status(200).json({
      success: true,
      data: {
        provider: 'gemini',
        reply,
      },
    });
  } catch (error) {
    if (error?.code === 'AI_TIMEOUT') {
      // Diagnostics contain only model, phase, elapsedMs, and requestId.
      logger.error('AI assistant request timed out', {
        requestId: req?.id,
        ...error?.diagnostics,
      });

      return res.status(504).json({
        success: false,
        message: 'AI assistant request timed out',
      });
    }

    if (
      error?.code === 'AI_UPSTREAM_ERROR' &&
      error.status === 429
    ) {
      return res.status(429).json({
        success: false,
        message: 'AI assistant is busy. Please try again later.',
      });
    }

    if (
      error?.code === 'AI_NOT_CONFIGURED' ||
      error?.code === 'AI_UPSTREAM_ERROR' ||
      error?.code === 'AI_EMPTY_RESPONSE' ||
      error?.code === 'AI_REQUEST_FAILED'
    ) {
      logger.error('AI assistant request failed', {
        requestId: req?.id,
        errorCode: error?.code,
        ...error?.diagnostics,
      });

      return res.status(502).json({
        success: false,
        message: 'AI assistant is temporarily unavailable',
      });
    }

    logError('Unexpected AI assistant error', error, req);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
}
