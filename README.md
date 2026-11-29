# NIRBHAYARAKSHA

Women’s safety web app (React + Vite frontend, Node/Express backend, MongoDB).

## Frontend (repo root)

- Install: `npm ci`
- Dev: `npm run dev`
- Build: `npm run build`
- Lint: `npm run lint`

### Environment (Vite)

Create a `.env` in the repo root (copy from `.env.example`):

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

## Backend

See `backend/README.md` and `backend/ENV.example`. The API base used by the frontend is typically `http://localhost:5000/api`.

## Important notes

- **No real SMS/WhatsApp delivery**: SOS and safety-timer expiry flows create **simulated notification records** only. The UI must not claim real messaging.
- **Duress PIN**: the backend intentionally does **not** reveal whether a duress PIN was used to the client; duress-specific client behavior is limited by this design.
- **AI assistant** (`POST /api/ai/assistant`): requires a valid `GEMINI_API_KEY` (and related backend config). Without it the endpoint returns `503`. Do not commit real API keys.
- **Secrets**: never commit real `JWT_SECRET`, database URIs, or API keys. Use `.env` files locally (gitignored).

## Project layout (high level)

- `src/` — React frontend (integrated with backend APIs in `src/lib/*`)
- `backend/` — Express API, docs in `backend/docs/`
- `aftershock-site/`, `presentation/` — separate/unrelated folders (do not mix into app work)
