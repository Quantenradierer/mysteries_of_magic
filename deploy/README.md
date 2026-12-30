# Deploying mysteries-server

A Compose stack: `mysteries-server` behind Caddy, which terminates TLS and forwards HTTP and WebSocket traffic.

## Start

1. Point a DNS name at the host and open ports 80 and 443.
2. `cp deploy/.env.example deploy/.env` and set `MYSTERIES_DOMAIN` and `MYSTERIES_CORS_ORIGINS`.
3. `docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build`
4. `curl https://$MYSTERIES_DOMAIN/health` answers `ok`.

## Settings

| Variable | Meaning |
| --- | --- |
| `MYSTERIES_CORS_ORIGINS` | Page origins allowed to call the server, comma-separated. Unset allows only local pages (localhost). `*` allows any origin; do not use it in production. |
| `MYSTERIES_SERVER_DATA` | State directory, `/data` in the image (volume `mysteries-data`). |
| `MYSTERIES_SERVER_ADDR` | Listen address, `0.0.0.0:8080` in the image. |
| `MYSTERIES_SERVER_GRACE_SECS` | Seconds a dropped player keeps the seat before the AI takes it. |

## State and security

- `/data` holds `game-<id>.mystg` (one per game) and `lobby.json` (accounts and open games). Back up the volume.
- Seat tokens and account tokens are stored as SHA-256 hashes; passwords as salted PBKDF2-HMAC-SHA256. A file leak does not reveal a usable token. A save (`.mystg`) still holds every seat's hidden game state, so protect the volume.
- The container runs as the non-root user `mysteries` (uid 10001). Its healthcheck runs `mysteries-server --health`.
- Only Caddy publishes ports; the server port 8080 is internal to the Compose network.
- Old files with plain-text tokens are read and rewritten as hashes on their next save.
