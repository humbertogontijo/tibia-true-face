# Tailscale (SOCKS5 only, userspace) + tinyproxy on :3128.
# tinyproxy terminates HTTP CONNECT locally and forwards via SOCKS to tailscaled, avoiding
# Tailscale's built-in outbound HTTP proxy (`TS_OUTBOUND_HTTP_PROXY_LISTEN`), which can misbehave
# for HTTPS CONNECT on some exit-node / IPv6 setups.
#
# Set TS_EXTRA_ARGS with `--exit-node=<unique-name-or-ip>` so SOCKS egress uses your residential IP.
FROM alpine:3.21

RUN apk add --no-cache ca-certificates tinyproxy tini tailscale

COPY tinyproxy.conf /etc/tinyproxy/tinyproxy.conf
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh && mkdir -p /var/lib/tailscale /run/tinyproxy

ENV TS_STATE_DIR=/var/lib/tailscale \
    SOCKS_PORT=1080

EXPOSE 3128

ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]
