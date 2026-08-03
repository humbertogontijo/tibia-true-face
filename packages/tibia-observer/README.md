# tibia-observer

Browser-compatible client library and Node CLI for the official [Tibia Observer](https://observer.tibia.com) API.

Works in browsers, Bun, and Node 20+ via `fetch` / `crypto.randomUUID` (no Node-only APIs in the library entry).

## Install

```bash
npm install tibia-observer
# CLI
npm install -g tibia-observer
```

## Library

```ts
import {
  fetchObserverMiniWorldChanges,
  ensureMiniWorldChangeRules,
} from 'tibia-observer'

await ensureMiniWorldChangeRules({
  bearerToken: bearer,
  worlds: ['Yubra', 'Sombra'],
})
const active = await fetchObserverMiniWorldChanges({ bearerToken: bearer })
```

CipSoft allows at most **5** mini-world-change notification rules (one world each) **per Observer connection**.

tibiagram stores community-contributed connections (user App Tokens) and runs a **planner + per-world poll** fan-out on the `observer` queue. Set `OBSERVER_TOKEN_ENCRYPTION_KEY` so bearers can be stored encrypted.

On servers (Bun/Node), set `TIBIA_FETCH_PROXY` (same HTTP proxy as bazaar, e.g. Tailscale exit node) so requests to `observer.tibia.com` are not blocked by Cloudflare with HTTP 403. Browsers ignore this env.

## CLI

```bash
tibia-observer status
tibia-observer login --token ABCDE --device M2007J20CG
tibia-observer configure-mwc --bearer "$BEARER" --worlds Yubra,Sombra
tibia-observer mwc --bearer "$BEARER"
tibia-observer worlds --bearer "$BEARER"
```
