# Tailscale userspace + SOCKS5 on :1080 (exit node via TS_EXTRA_ARGS).
# Worker uses TIBIA_FETCH_PROXY=socks5://…:1080 with socks-proxy-agent + fetch dispatcher.
#
# Docs: https://tailwindscale.com/docs/concepts/userspace-networking
FROM tailscale/tailscale:stable

EXPOSE 1080

ENV TS_USERSPACE=true \
    TS_AUTH_ONCE=true \
    TS_STATE_DIR=/var/lib/tailscale \
    TS_SOCKS5_SERVER=:1080
