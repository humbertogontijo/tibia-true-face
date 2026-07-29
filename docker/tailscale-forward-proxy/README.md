# Tailscale HTTP proxy sidecar (Coolify / Docker)

This image runs [`tailscale/tailscale`](https://hub.docker.com/r/tailscale/tailscale) with **userspace networking** and **`TS_OUTBOUND_HTTP_PROXY_LISTEN=:1080`**.

Egress uses your **[exit node](https://tailscale.com/kb/1103/exit-nodes)** when `TS_EXTRA_ARGS` includes `--exit-node=…`.

Typical layout:

1. **Home**: Tailscale exit node (`--advertise-exit-node`), approved in admin.
2. **Coolify**: `docker-compose.yml` runs this service and persists **`/var/lib/tailscale`**.
3. **Bun fullstack**: **`TIBIA_FETCH_PROXY=http://tailscale:1080`**. Tibia requests pass it to Bun's per-request `fetch` `proxy` option.

### Debug from the container

```sh
curl --max-time 15 -vk --proxy http://127.0.0.1:1080 https://example.com/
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

Persist **`TS_STATE_DIR=/var/lib/tailscale`** with a volume.

## ACLs

Allow this node to **use** exit nodes if your tailnet ACL restricts that.

## Health / readiness

The proxy has no ordinary HTTP `/`; use Tailscale [`TS_ENABLE_HEALTH_CHECK`](https://tailscale.com/docs/features/containers/docker/docker-params) or a TCP check on **1080**.

## References

- [Tailscale Docker env vars](https://tailscale.com/docs/features/containers/docker/docker-params)