#!/bin/sh
set -eu

echo "[entrypoint] running db migrate + emq-bootstrap"
bun run db:migrate

echo "[entrypoint] starting fullstack"
export NODE_ENV=production
export TTF_NEXT_DEV=0
exec bun run start