# Qobustan — Azerbaijani Village Life

A browser-playable 3D village prototype with a centralized Node.js multiplayer service. The browser connects only to the service's `/ws` WebSocket endpoint; no WebRTC, peer-to-peer links, or client-hosted rooms are used.

## Included in this playable build

- Procedural Three.js village: rolling hills, forest instancing, paved and rural roads, homes, shop, tea house, mosque, gardens, cemetery, and two driveable cars.
- Third-person walking/running/jumping, orbit camera, optional free camera, keyboard and mobile joystick controls.
- Centralized public/private rooms, join-by-code, matchmaking, 8-player default capacity, presence, 60-second reconnection window, server-validated movement, vehicle occupancy/driving, shared interactions, work/food/tea/house economy, barbecue, and 1v1 domino with server-dealt hands and validated moves.
- IndexedDB-backed browser-side preferences and PostgreSQL-backed profiles, inventory, and property claims when `DATABASE_URL` is configured. Without PostgreSQL, the server labels the economy as session-only; browser preferences remain local.
- Health check, ping/pong heartbeat, bounded payloads, message/connection throttling, bounded room capacity, graceful shutdown, and a Render Blueprint.

This is a working first release, not a claim that every feature in the original specification is complete. In particular, multiplayer domino currently supports 1v1 (not 2v2/four-player); there is no full persistent inventory/character customization, interior house scenes, voice/text chat, weather simulation, day/night gameplay, or mobile-device QA in this build. Render-hosted two-instance scaling is intentionally not configured; keep the service at one instance while rooms are held in memory.

## Run locally

Requirements: Node.js 20+.

```sh
npm install
npm start
```

Open `http://localhost:3000`. The frontend and WebSocket endpoint are served from the same process. Locally it selects `ws://`; when the page is served over HTTPS it selects `wss://` automatically. `PORT` defaults to 3000 and the service binds to `0.0.0.0`.

For development, `npm run dev` uses Node's watch mode. `npm test` runs the multiplayer integration test suite.

### PostgreSQL

Set `DATABASE_URL` to a PostgreSQL connection string. The service creates the small profile and property-ownership tables on startup. With no working database configured, coins, inventory counts, and house claims reset with the server room/session and are explicitly treated as session-only.

## Deploy to Render

1. Push this project to a GitHub repository.
2. In Render, choose **New → Blueprint**, connect the repository, and approve the `render.yaml` Blueprint.
3. The Blueprint creates one Node Web Service plus a PostgreSQL database, runs `npm install`, starts with `npm start`, and checks `/healthz`.
4. Wait for the service to become healthy, then open its Render URL. HTTPS and WSS are selected automatically by the client.
5. Keep one service instance while in-memory rooms are used. Do not increase instance count until room state and routing are moved to a shared coordination layer.

If you do not want PostgreSQL, remove the database block and `DATABASE_URL` entry from the Blueprint; the game remains playable but server-side profile data is session-only.

## Configuration

- `PORT`: Render-provided HTTP port (default 3000 locally).
- `MAX_ROOM_SIZE`: room capacity, default 8 (bounded at 32).
- `DATABASE_URL`: optional PostgreSQL connection string.
- `NODE_ENV`: controls production static caching and PostgreSQL TLS.

## Room protocol outline

- Client sends `hello` with a display name and reconnect token.
- Client sends `createRoom`, `joinRoom`, or `matchmake`.
- Movement uses normalized input vectors, never client-authored player coordinates. The server applies movement and broadcasts snapshots.
- Interaction, vehicle occupancy, economy, property claims, and domino moves are checked by the server before shared state is changed.
- The server retains a disconnected player for up to 60 seconds for token-based reconnection.

## Package-lock note

The build sandbox could not resolve `registry.npmjs.org` (DNS `ENOTFOUND`), so the included `package-lock.json` contains the declared top-level dependency set but not the resolved transitive tree. Run `npm install` from the repository once registry access is available; npm will hydrate the lockfile. The Render Blueprint also uses `npm install`.

The referenced gameplay video was not present in the chat attachments, so the prototype follows the written visual brief rather than a frame-by-frame comparison.
