#!/bin/sh
set -eu

TS_STATE_DIR="${TS_STATE_DIR:-/var/lib/tailscale}"
SOCKS_PORT="${SOCKS_PORT:-1080}"
TS_SOCKET="${TS_SOCKET:-/tmp/tailscaled.sock}"

mkdir -p "$TS_STATE_DIR" /run/tinyproxy

cleanup() {
  kill "${TPID:-}" 2>/dev/null || true
}
trap cleanup INT TERM

tailscaled \
  --tun=userspace-networking \
  --socks5-server=":${SOCKS_PORT}" \
  --statedir="$TS_STATE_DIR" \
  --socket="$TS_SOCKET" &
TPID=$!

i=0
while [ ! -S "$TS_SOCKET" ]; do
  i=$((i + 1))
  if [ "$i" -gt 90 ]; then
    echo "entrypoint: tailscaled socket not ready" >&2
    exit 1
  fi
  sleep 1
done

AUTH_ARGS=""
if [ -n "${TS_AUTHKEY:-}" ]; then
  AUTH_ARGS="$AUTH_ARGS --auth-key=${TS_AUTHKEY}"
fi
if [ -n "${TS_HOSTNAME:-}" ]; then
  AUTH_ARGS="$AUTH_ARGS --hostname=${TS_HOSTNAME}"
fi

# shellcheck disable=SC2086
tailscale --socket="$TS_SOCKET" up $AUTH_ARGS ${TS_EXTRA_ARGS:-} || {
  STATUS_UP=$?
  cleanup
  exit "$STATUS_UP"
}

# Alpine tinyproxy: -d = stay in foreground (see tinyproxy -h).
tinyproxy -d -c /etc/tinyproxy/tinyproxy.conf
STATUS=$?
cleanup
exit "$STATUS"
