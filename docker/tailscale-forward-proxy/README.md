# Tailscale + tinyproxy (Railway / Docker)

This image runs:

1. **`tailscaled`** in **userspace** mode with **SOCKS5 on `:1080` only** (no Tailscale built‑in outbound HTTP proxy on `:3128`).
2. **`tinyproxy`** on **`:3128`**, configured with **`upstream socks5 127.0.0.1 1080`** so **HTTP `CONNECT`** is handled by tinyproxy and forwarded over SOCKS into Tailscale.

That avoids **`TS_OUTBOUND_HTTP_PROXY_LISTEN`** (Tailscale’s own CONNECT handler), which can misbehave for HTTPS on some **exit‑node / IPv6** setups while proxied **`http://` on port 80** still works.

Egress still follows **`tailscale up … --exit-node=…`** (same SOCKS path as before).

Typical layout:

1. **Home**: Tailscale **exit node** (`--advertise-exit-node`), approved in admin.
2. **Railway**: deploy this image as a separate service; mount **`/var/lib/tailscale`**.
3. **Worker / fullstack**: `TIBIA_FETCH_PROXY=http://<this-service>.railway.internal:3128`

### IPv6 note

If **HTTPS via SOCKS still stalls** but **direct `curl https://` on the exit box works after falling back to IPv4**, fix **broken IPv6 / DNS ordering on the home network** or run **tinyproxy + Tailscale on plain Linux at home** instead of relying on exit forwarding only. tinyproxy does not by itself fix Tailscale’s upstream address choice.

### tinyproxy `Allow`

[`tinyproxy.conf`](tinyproxy.conf) allows RFC1918 + localhost. If Railway rejects connections with **403**, extend **`Allow`** for your internal CIDRs (including IPv6 `fd12:…` if clients connect over IPv6).

## Build

From repo root:

```sh
docker build -t ttf-tailscale-forward-proxy docker/tailscale-forward-proxy
```

## Environment variables

| Variable | Purpose |
|----------|---------|
| `TS_AUTHKEY` | [Auth key](https://login.tailscale.com/admin/settings/keys). |
| `TS_EXTRA_ARGS` | e.g. `--exit-node=<unique-name-or-ip> --accept-dns=false` |
| `TS_HOSTNAME` | Optional stable tailnet hostname. |
| `TS_STATE_DIR` | Default `/var/lib/tailscale` — **persist as a volume**. |
| `SOCKS_PORT` | Default **1080**; must match `upstream socks5` in `tinyproxy.conf`. |

## References

- [Tailscale userspace networking](https://tailscale.com/docs/concepts/userspace-networking)
- [tinyproxy upstream](https://tinyproxy.github.io/)
