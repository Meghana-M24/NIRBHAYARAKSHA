import {
  askGemini,
  isGeminiConfigured,
} from './gemini.service.js';
import { logError } from '../utils/logger.js';

const MAX_MESSAGE_LENGTH = 1000;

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

  if (!isGeminiConfigured()) {
    return res.status(503).json({
      success: false,
      message: 'AI assistant is not configured on this server',
    });
  }

  try {
    const reply = await askGemini(message);

    return res.status(200).json({
      success: true,
      data: {
        provider: 'gemini',
        reply,
      },
    });
  } catch (error) {
    if (error?.code === 'AI_TIMEOUT') {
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
      logError('AI assistant request failed', error, req);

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
