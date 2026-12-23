# Sign in with Global (developer program, beta)

Status: **design + early-access UI only**. The authorization server is NOT
open yet: no URL, no client registration, no token is issued. This document
describes the secure flow so it can be implemented without cutting corners.

## What is already in the app

- Settings → **Developer** (Professional group), visible only to **verified
  and Business** accounts (early access).
- The page explains the concept; it never shows a fake URL or a fake button.

## Goal

An external app can let a member log in with their Global account and then
create its own account from the member's **public** Global profile.

Security requirements (from the request):

- The app that shares the URL must **never** be able to connect to the
  member's account.
- No sensitive parameter is returned to that app.
- Only the member who actually logged in is connected.

## Protocol: OAuth 2.0 Authorization Code + PKCE (S256)

```
App                     Member                 Global auth server
 |  open /authorize?client_id&redirect_uri&state&code_challenge&scope
 |------------------------>|                          |
 |                         | log in to Global          |
 |                         | consent screen            |
 |                         |-------------------------->|
 |<--- 302 redirect_uri?code=ONE_TIME&state ------------|
 |  server-side: POST /token (code, code_verifier, client_id)
 |----------------------------------------------------->|
 |<--- { access_token (short TTL), id_token, scope } ----|
```

Rules:

1. **Code** : one-time, random (>= 128 bits), TTL <= 60 s, bound to
   `client_id`, exact `redirect_uri`, `code_challenge`, member uid.
2. **PKCE S256 mandatory** : the app must prove it started the flow
   (`code_verifier` hashed = `code_challenge`). No implicit flow, no code in
   the URL for a public client without PKCE.
3. **Exact redirect_uri match** (registered, no wildcard, https only except
   localhost).
4. **`state`** returned untouched (CSRF protection on the app side).
5. **Token endpoint server-side only**: the access token is never placed in a
   browser URL or fragment.
6. **Scopes minimal** : `profile:read` (pseudo, avatar, bio, badge) and
   optionally `email` only with an explicit consent, never by default.
   No scope can read messages, private data or write anything.
7. **Consent screen** : shows the app name, the requested scope and the
   member's account.
8. **Rate limiting + audit log** of every authorize/token request.
9. **Revocation** : the member can unlink an app (Settings → Developer).
10. **Client authentication** : confidential clients use a secret hashed at
    rest; public clients (mobile/SPA) rely on PKCE.

## Data model (planned)

```json
"devProgram": {
  "apps": {
    "$clientId": {
      "name": "My app",
      "ownerUid": "…",
      "redirectUris": ["https://app.example/callback"],
      "scopes": ["profile:read"],
      "secretHash": "…",
      "createdAt": 0,
      "status": "pending|approved|revoked"
    }
  },
  "grants": {
    "$uid": { "$clientId": { "scopes": ["profile:read"], "at": 0 } }
  },
  "codes": { "$codeHash": { "clientId": "", "uid": "", "challenge": "", "redirectUri": "", "expiresAt": 0, "used": false } }
}
```

Codes are stored hashed and deleted after use. No long-term behaviour data.

## Why it cannot be shipped half-done

A login provider that returns anything sensitive to the app, or that skips
PKCE / exact redirect checks / one-time codes, would let an attacker take over
accounts. It must be implemented server-side (Vercel functions), reviewed and
tested (open redirect, code replay, CSRF, token leakage) before it opens.

## Next steps

1. Implement `/api/oauth/authorize` and `/api/oauth/token` with PKCE.
2. Client registration UI (Developer settings).
3. Consent screen.
4. Revocation + audit log.
5. Security review and tests.
6. Only then enable the beta for certified accounts.
