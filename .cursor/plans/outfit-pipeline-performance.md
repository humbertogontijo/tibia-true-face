# Outfit pipeline: straight path (performance + transfer + fidelity)

This revision removes ambiguities from the earlier outline: **one asset strategy**, **one preview decode path**, **concrete network behavior**, and **everything listed is in scope for implementation** (no “phase 2” or “optional”).

---

## 1. OTClient behavior we must match (non-negotiable reference)

- **Per outfit `ThingType`**: for each `(direction xPattern, addon yPattern, mount zPattern)` the client draws **layer 0**, then **four multiply passes** (yellow/red/green/blue masks × head/body/legs/feet colors).
- **Addons**: multiple **yPattern** slices composited in order; bitmask `addons & (1 << (y-1))` for y &gt; 0.
- **Mount**: mount creature drawn **under** the player; rider uses **mounted zPattern** when `getMount() != 0` (OTClient clamps `zPattern`).

Our **single merged template** + per-pixel multiply is an acceptable stand-in for the four passes **if** source pixels are clean (no GIF quantization). **PNG stills from raw RGBA** are the fix for that.

---

## 2. Asset format: single choice

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Format for **web-facing** outfit stills | **PNG** (RGBA, 8-bit per channel) | Universal decode, no GIF palette loss, `drawImage` → `getImageData` is stable. Pixel art at 32–128px stays small (typically a few KB per file). |
| Animated GIF in `public/v1/outfits` | **Stop generating GIFs** for the paths the app uses | Today only the **first frame** is used; animated GIF wastes **bytes on the wire** and **decode time** for no user-visible benefit. |
| Compression vs PNG | **Do not** add WebP/AVIF in the first pass | Avoids dual formats and decode branches; PNG + caching yields enough transfer savings. Revisit only if profiling shows PNG as bottleneck. |

**Generator** ([`packages/tibia-assets/src/generateOutfitGifs.ts`](packages/tibia-assets/src/generateOutfitGifs.ts)):

- For each distinct `(outfitId, z, y, x, template)` group, emit **exactly one** file:  
  `public/v1/outfits/{id}/{z}_{y}_{x}.png` and `public/v1/outfits/{id}/{z}_{y}_{x}_template.png`  
  using the **first animation phase** only (same as current “first frame” behavior).
- **Remove** GIF encoding for these outputs (or delete GIF branch entirely from this module so build output is PNG-only).
- Update [`apps/web/scripts/generate-tibia-assets.ts`](apps/web/scripts/generate-tibia-assets.ts) comments and any Turbo/docs that mention GIF.

**Web** ([`apps/web/src/lib/tibiaOutfitColorize.ts`](apps/web/src/lib/tibiaOutfitColorize.ts)):

- Rename URL helper to something like `tibiaV1OutfitAssetUrl` and use **`.png`** only.
- **Remove** GIF fallback for v1 paths (no dual extension try). Fallback remains **only** [`outfitImageUrl`](apps/web/src/lib/outfitLookTypes.ts) (static.tibia.com) when v1 PNG **404** or load fails.

---

## 3. Performance and data transfer (concrete)

### 3.1 Fewer bytes per preview

- **One frame per file** (above) cuts payload vs animated GIF.
- **No duplicate assets**: do not ship both GIF and PNG for the same key.

### 3.2 Fewer HTTP requests

- **Per preview**, requests are bounded:  
  `2 × (number of Y-layers)` PNGs (base + template per layer) + optional mount PNGs.  
  No change to count, but each request is smaller and faster to decode.

### 3.3 Browser caching (HTTP)

- Add **static headers** in [`apps/web/next.config.ts`](apps/web/next.config.ts) (or equivalent) for `source: /v1/outfits/:path*`, headers:  
  `Cache-Control: public, max-age=31536000, immutable`  
  so repeat visits do **not** re-download outfit PNGs.  
  Assumption: `v1` is bumped when assets change (already the project convention).

### 3.4 Application-level cache (memory)

- Implement a **small LRU** (e.g. max **64** entries) keyed by:  
  `lookTypeId|addons|mountId|z|x|head|primary|secondary|detail`  
  storing **`Blob` URL** or **`ImageBitmap`** for the **final** composited preview (after colorize + mount composite).
- **Dedupe in-flight loads**: `Map<string, Promise<...>>` so the same URL is not fetched twice when multiple cards mount together.
- **Revoke** `URL.revokeObjectURL` when LRU evicts or on cache clear.

### 3.5 Main thread cost

- **Colorize + composite** stays synchronous on the main thread for simplicity, but **decode** can use `createImageBitmap(fetch)` where supported to move decode off the critical path before `getImageData` (or draw to canvas from bitmap).  
- If a single frame of work still janks the slider, add **`requestIdleCallback`** to schedule colorize after paint (only if profiling shows need).

### 3.6 Avoid huge data URLs in React state

- Replace `canvas.toDataURL('image/png')` as the **primary** display path with **`canvas.toBlob` → `URL.createObjectURL`** for the preview `<img src=...>`, revoking old URLs when deps change.  
  Keeps **memory** and **string churn** down vs megabyte data URLs.

---

## 4. Fidelity (same delivery, no separate “later” track)

- **Direction**: Add **`x` (1–4)** to preview state (default **3** = south). Wire [`TIBIA_V1_OUTFIT_PREVIEW_X`](apps/web/src/lib/tibiaOutfitColorize.ts) from props through `TibiaOutfitPreview` and `buildColorizedV1OutfitPreview` so cards can stay south-only while the **editor** exposes direction control.
- **Backdrop**: Outfit preview container uses **dark neutral background** + **CSS checkerboard** behind alpha so holes are not confused with white UI.
- **Mask logic**: After PNG is in place, **re-evaluate** `classifyTemplateMask`: if artifacts remain, tighten to **dominant-channel** classification for template RGB (document rule in code comments) so edge pixels map to one of four slots without nearest-of-four blowing up on greys.

---

## 5. Outfit editor UI (in scope)

- **Direction**: Segmented control or four arrow buttons (N/E/S/W) bound to `x = 1..4`.
- **Preview chrome**: Same backdrop as above; optional **slightly larger** preview region (e.g. fixed 192×192 CSS box, sprite `object-contain object-bottom`) to read closer to Tibia’s window.

---

## 6. Testing (in scope)

- **Unit**: URL builder for PNG paths; `outfitPatternYPathIndices`; LRU key stability.
- **Smoke**: Load one known outfit id PNG pair in a test environment and assert `buildColorizedV1OutfitPreview` returns non-null `ImageData` of expected width/height.

---

## 7. Execution order (straight path)

1. Change **generator** → PNG-only stills; remove GIF output for outfit stills; regenerate assets in dev/CI.
2. Change **web URLs + loaders** → `.png` only; remove GIF attempt for v1.
3. Add **Next.js cache headers** for `/v1/outfits/**`.
4. Implement **LRU + in-flight dedupe + blob URL** in preview layer ([`tibia-outfit-preview.tsx`](apps/web/src/components/tibia-outfit-preview.tsx) + [`tibiaOutfitColorize.ts`](apps/web/src/lib/tibiaOutfitColorize.ts)).
5. Add **direction `x`** to preview API and **editor UI**.
6. **Editor** preview chrome (dark + checkerboard, size tweak).
7. **Tune mask** classification if needed after PNG is live.
8. **Tests** as above.

---

## 8. Explicit non-goals (to avoid scope creep)

- **No** WebP/AVIF until PNG + caching are measured insufficient.
- **No** full idle/walk **animation** in this plan (would require sprite strips or video; conflicts with “single frame” transfer minimization unless explicitly added later as a separate feature).
- **No** server-side rendering of colored PNGs (keeps deploy simple; client colorize stays).

This document supersedes ambiguous “PNG optional / later worker” language from the prior plan.

---

## 9. Implementation status (applied in repo)

- **Generator** — [`packages/tibia-assets/src/generateOutfitGifs.ts`](packages/tibia-assets/src/generateOutfitGifs.ts): PNG via `pngjs` (`PNG.sync.write`), first phase only, default **four** orientations; `generateOutfitPngStills` + `generateOutfitGifs` alias; `gif-encoder-2` removed.
- **Script** — [`apps/web/scripts/generate-tibia-assets.ts`](apps/web/scripts/generate-tibia-assets.ts): calls `generateOutfitPngStills`, comments updated.
- **Web** — [`tibiaOutfitColorize.ts`](apps/web/src/lib/tibiaOutfitColorize.ts): `tibiaV1OutfitAssetUrl` (`.png`), `directionX`, `loadImageElementDeduped`, dominant-channel fallback in `classifyTemplateMask`.
- **Preview cache** — [`tibiaOutfitPreviewCache.ts`](apps/web/src/lib/tibiaOutfitPreviewCache.ts): LRU 64, blob URLs, in-flight dedupe.
- **UI** — [`tibia-outfit-preview.tsx`](apps/web/src/components/tibia-outfit-preview.tsx): `directionX`, blob cache. [`outfit-editor.tsx`](apps/web/src/components/outfit-editor.tsx): N/E/S/W, checkerboard + dark bg, larger preview.
- **Next** — [`next.config.ts`](apps/web/next.config.ts): long-cache headers for `/v1/outfits/:path*`.
- **Tests** — [`tibiaOutfitColorize.test.ts`](apps/web/src/lib/tibiaOutfitColorize.test.ts); `apps/web` `npm run test` / `bun test`. `tsconfig` excludes `**/*.test.ts` from `tsc` (Bun provides `bun:test` at runtime).

**Follow-up:** Regenerate `public/v1/outfits/**` with `bun run --cwd apps/web generate:tibia-assets` so on-disk assets are PNG (remove old `.gif` files in that tree if present).
