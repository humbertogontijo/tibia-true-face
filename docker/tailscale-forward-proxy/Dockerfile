# Tailscale sidecar: outbound HTTP proxy on :3128 + SOCKS5 on :1080 (same egress path).
# Traffic exits via your home exit node when TS_EXTRA_ARGS includes --exit-node=<hostname>.
#
# Docs: https://tailscale.com/docs/concepts/userspace-networking
FROM tailscale/tailscale:stable

EXPOSE 3128 1080

ENV TS_USERSPACE=true \
    TS_AUTH_ONCE=true \
    TS_STATE_DIR=/var/lib/tailscale \
    TS_OUTBOUND_HTTP_PROXY_LISTEN=:3128 \
    TS_SOCKS5_SERVER=:1080
