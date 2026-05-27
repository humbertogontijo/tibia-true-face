# Tailscale SOCKS5 sidecar (Railway / Docker)

This image runs [`tailscale/tailscale`](https://hub.docker.com/r/tailscale/tailscale) with **userspace networking** and **`TS_SOCKS5_SERVER=:1080`** only (no Tailscale outbound HTTP proxy).

Egress uses your **[exit node](https://tailscale.com/kb/1103/exit-nodes)** when `TS_EXTRA_ARGS` includes `--exit-node=…`.

Typical layout:

1. **Home**: Tailscale exit node (`--advertise-exit-node`), approved in admin.
2. **Railway**: deploy this service; persist **`/var/lib/tailscale`**.
3. **Worker / fullstack**: **`TIBIA_FETCH_PROXY=socks5://<service>.railway.internal:1080`** (or **`socks5h://`**). Run the worker on **Node** (`apps/worker`); it uses **`socks-proxy-agent`** as the `fetch` **`dispatcher`** (`scrapers/tibia-official/src/bazaar/http.ts`). Bun does not support SOCKS ([oven-sh/bun#16812](https://github.com/oven-sh/bun/issues/16812)).

### Debug from the container

```sh
curl --max-time 15 -vk --socks5-hostname 127.0.0.1:1080 https://example.com/
```

## Build

From repo root:

```sh
docker build -t ttf-tailscale-forward-proxy docker/tailscale-forward-proxy
```

## Environment variables

| Variable | Purpose |
|----------|---------|
| `TS_AUTHKEY` | [Auth key](https://login.tailscale.com/admin/settings/keys). |
| `TS_EXTRA_ARGS` | e.g. `--exit-node=<unique-name-or-ip> --accept-dns=false`. |
| `TS_HOSTNAME` | Optional stable tailnet hostname. |

Persist **`TS_STATE_DIR=/var/lib/tailscale`** with a Railway volume.

## ACLs

Allow this node to **use** exit nodes if your tailnet ACL restricts that.

## Health / readiness

SOCKS has no plain HTTP `/`; use Tailscale [`TS_ENABLE_HEALTH_CHECK`](https://tailscale.com/docs/features/containers/docker/docker-params) or a TCP check on **1080**.

## References

- [Tailscale Docker env vars](https://tailscale.com/docs/features/containers/docker/docker-params)