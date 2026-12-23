# Public API & bots (plan) - not enabled

Status: the **read-only public API (v1) is enabled** on Vercel:

- `GET /api/v1/posts?limit=20` - latest public posts
- `GET /api/v1/posts?id=<postId>` - one public post
- `GET /api/v1/profile?username=<pseudo>` - public profile fields

No key is required for public data (it is already public in the app), every
endpoint is rate limited and CORS-enabled (`*`). **Bots and write access stay
blocked** until the plan below is implemented.

## Goals

1. A read-only public API for developers (posts, profiles, trends).
2. Bot accounts that can publish through the API.

## Principles

- Nothing is public until `PUBLIC_API_ENABLED=true` is set in the Vercel
  environment (default: disabled).
- Every endpoint checks the flag first and answers `404` while disabled.
- API keys are hashed server-side, never stored in clear, never in the client.
- Same privacy rules as the app: private profiles, blocks, mutes and
  moderation states are respected (reuse the visibility gate).
- Aggressive rate limiting per key and per IP (see `client/api/_lib/rateLimit.js`).

## Planned endpoints (v1)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/posts?limit=&cursor=` | Public posts (visibility gate applied) |
| GET | `/api/v1/posts/:id` | One public post |
| GET | `/api/v1/profiles/:username` | Public profile |
| GET | `/api/v1/trends` | Detected trends (`engine/trends.js`) |
| GET | `/api/v1/sitemap` | Same data as the dynamic sitemap |

## Bots

- A bot is a normal account with a `bots/{uid}` record written by staff only:
  `{ name, owner, createdAt, scopes: ["post:write"] }`.
- The bot posts with its own API key; `posterId` is always the bot uid
  (no impersonation possible).
- Rules must validate that the write comes from the bot owner's key.
- Every bot post is labelled in the UI (`post.bot === true`, a small badge).

## Database additions (when enabled)

```json
"bots": {
  "$uid": {
    ".read": true,
    ".write": "staff only",
    ".validate": "newData.hasChildren(['name','owner','createdAt'])"
  }
},
"apiKeys": {
  "$keyHash": {
    ".read": false,
    ".write": "staff only"
  }
}
```

## Steps before enabling

1. Rules + indexes deployed.
2. Endpoints written and unit-tested (visibility, rate limit, 404 when off).
3. Abuse review (spam, scraping, cost).
4. Flag turned on in a preview deployment first.
5. Documentation page for developers.
