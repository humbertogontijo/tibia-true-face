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
  parseObserverMwcWorlds,
} from 'tibia-observer'

const worlds = parseObserverMwcWorlds(process.env.OBSERVER_MWC_WORLDS)
await ensureMiniWorldChangeRules({
  bearerToken: process.env.OBSERVER_BEARER_TOKEN!,
  worlds,
})
const active = await fetchObserverMiniWorldChanges({
  bearerToken: process.env.OBSERVER_BEARER_TOKEN!,
})
```

CipSoft allows at most **5** mini-world-change notification rules (one world each). Use `OBSERVER_MWC_WORLDS` for the worlds to cover.

On servers (Bun/Node), set `TIBIA_FETCH_PROXY` (same HTTP proxy as bazaar, e.g. Tailscale exit node) so requests to `observer.tibia.com` are not blocked by Cloudflare with HTTP 403. Browsers ignore this env.

## CLI

```bash
tibia-observer status
tibia-observer login --token ABCDE --device M2007J20CG
tibia-observer configure-mwc --bearer "$OBSERVER_BEARER_TOKEN" --worlds Yubra,Sombra
tibia-observer mwc --bearer "$OBSERVER_BEARER_TOKEN"
tibia-observer worlds --bearer "$OBSERVER_BEARER_TOKEN"
```
