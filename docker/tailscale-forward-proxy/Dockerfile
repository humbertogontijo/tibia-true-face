# Tailscale userspace + HTTP proxy on :1080 (exit node via TS_EXTRA_ARGS).
# Bun fullstack uses TIBIA_FETCH_PROXY=http://tailscale:1080.
#
# Docs: https://tailscale.com/docs/concepts/userspace-networking
FROM tailscale/tailscale:stable

EXPOSE 1080

ENV TS_USERSPACE=true \
    TS_AUTH_ONCE=true \
    TS_STATE_DIR=/var/lib/tailscale \
    TS_OUTBOUND_HTTP_PROXY_LISTEN=:1080
