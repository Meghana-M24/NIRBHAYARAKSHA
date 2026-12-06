# AI Assistant (backend)

This folder contains the backend-only AI safety assistant for **NIRBHAYARAKSHA**.

**Contributor:** Lakshmick-1804 — AI assistant feature.

| File | Purpose |
| --- | --- |
| `ai.routes.js` | Mounts the protected `POST /api/ai/assistant` route with JWT auth and JSON body validation. |
| `ai.controller.js` | Validates the message, maps provider errors to HTTP responses, and shapes the reply. |
| `gemini.service.js` | Calls Google Gemini with a safety-focused system prompt, timeout, and header-based API key. |

## Setup

- Set `GEMINI_API_KEY` in `backend/.env` (or in the platform secret manager in production).
- `GEMINI_MODEL` is optional and defaults to `gemini-2.0-flash`.
- Without a key, `POST /api/ai/assistant` returns `503`.

## Security notes

- The API key is sent in a request header. It is never logged or returned by the API.
- The assistant is informational only. It cannot send SMS, contact trusted contacts, or access location.
- Do not send passwords, PINs, exact addresses, or other sensitive personal data in a message.
