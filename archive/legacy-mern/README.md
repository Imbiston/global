# Legacy MERN backend (archived)

This Express + MongoDB + Socket.io backend is inherited from the original
MERN template. The current product runs entirely on Firebase
(React client + Firebase Auth / Realtime Database / Storage + Cloud Functions),
so this code is **not deployed** and not used by the app.

It was moved here (with Git history preserved) instead of being deleted so it
can be restored if ever needed:

- `server.js`, `socketServer.js`
- `controllers/`, `models/`, `routes/`, `middleware/`, `util/`

To run it (from the repository root): `npm run server`
(it reads `.env` for `MONGODB_URI` and `TOKEN_KEY`).

Security notes before any redeploy: the JWT embeds `isAdmin`, `trust proxy` is
global, and there is no Helmet. See `audit/AUDIT-REPORT.md`.
