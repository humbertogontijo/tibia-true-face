# Tailscale outbound HTTP proxy (Railway / Docker)

This image wraps [`tailscale/tailscale`](https://hub.docker.com/r/tailscale/tailscale) so your containers get:

- **HTTP proxy** on **3128** (`TS_OUTBOUND_HTTP_PROXY_LISTEN`)
- **SOCKS5** on **1080** (`TS_SOCKS5_SERVER`)

Both use the same userspace egress path (including your **[exit node](https://tailscale.com/kb/1103/exit-nodes)**).

Typical layout:

1. **Home**: a machine on your tailnet runs Tailscale with `--advertise-exit-node`; you approve it as an exit node in the admin console.
2. **Railway**: deploy this image as a **separate service** in the same project as the worker.
3. **Railway private networking**: point the worker at `http://<this-service-hostname>.railway.internal:3128`.

The worker sets `TIBIA_FETCH_PROXY` to that URL (see root `.env.example` and `scrapers/tibia-official/src/bazaar/http.ts`).

### SOCKS5 vs HTTP proxy (debugging)

If **`curl --proxy http://127.0.0.1:3128 https://…`** hangs after TLS Client Hello but **`curl http://…`** works, compare:

```sh
curl --max-time 15 -vk --socks5-hostname 127.0.0.1:1080 https://example.com/
```

`Connection refused` on 1080 means **`TS_SOCKS5_SERVER` is not set** in that deployment; this image sets `:1080` by default. Ensure Railway exposes **no accidental override** that clears it.

If SOCKS HTTPS works but HTTP CONNECT does not, prefer SOCKS for the app **only if** your runtime supports `socks5://…` on `fetch` (check Bun docs).

## Build

From repo root:

```sh
docker build -t ttf-tailscale-forward-proxy docker/tailscale-forward-proxy
```

## Required environment variables

| Variable | Purpose |
|----------|---------|
| `TS_AUTHKEY` | [Auth key](https://login.tailscale.com/admin/settings/keys) (prefer reusable + tagged + ephemeral if you redeploy often). |
| `TS_EXTRA_ARGS` | Must include `--exit-node=<MagicDNS-name-of-home-machine>` so egress uses your residential IP. Example: `--exit-node=raspberrypi --accept-dns=false`. |

Optional:

| Variable | Purpose |
|----------|---------|
| `TS_HOSTNAME` | Stable name for this node in the admin UI (e.g. `railway-bazaar-proxy`). |

## Persistent state

Mount a volume on **`/var/lib/tailscale`** (`TS_STATE_DIR`). Without it, each deploy registers a new tailnet node.

On Railway: add a volume attached to this service and mount it at `/var/lib/tailscale`.

## Tailscale ACLs

Ensure your ACL allows this Railway node to **use** exit nodes (default ACLs often already allow this). Tighten with tags if you use tagged auth keys.

## Health / readiness

For Railway healthchecks you can enable Tailscale’s HTTP health endpoint via [`TS_ENABLE_HEALTH_CHECK`](https://tailscale.com/docs/features/containers/docker/docker-params) and `TS_LOCAL_ADDR_PORT` if needed; the proxy on 3128 speaks HTTP proxy protocol, not plain GET `/`.

## References

- [Tailscale Docker env vars](https://tailscale.com/docs/features/containers/docker/docker-params)
- [`TS_OUTBOUND_HTTP_PROXY_LISTEN`](https://tailscale.com/docs/concepts/userspace-networking)
