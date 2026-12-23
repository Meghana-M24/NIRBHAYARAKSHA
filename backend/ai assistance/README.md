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
- `GEMINI_MODEL` is optional and defaults to `gemini-3.5-flash-lite` (GA, free-tier-capable, low latency; `gemini-3.6-flash` is blocked for new/inactive projects).
- `MINIMAL` thinking is requested for `gemini-3.5-flash-lite`, `gemini-3.6-flash`, and `gemini-helium`; other model IDs use provider defaults.
- Upstream calls have a bounded 30-second timeout and emit phase-level diagnostic logs (model, status, timing, request ID) without logging keys, tokens, or conversation content.
- Without a key, `POST /api/ai/assistant` returns `503`.
- The endpoint accepts an optional bounded `history` array (up to 10 messages, each up to 2000 characters) with `user` or `assistant` roles. The server keeps its own system prompt and never accepts client-supplied system instructions.
- Run the focused AI tests with `npm run test:ai` from `backend/`.

## Security notes

- The API key is sent in a request header. It is never logged or returned by the API.
- The assistant is informational only. It cannot send SMS, contact trusted contacts, or access location.
- Do not send passwords, PINs, exact addresses, or other sensitive personal data in a message.
