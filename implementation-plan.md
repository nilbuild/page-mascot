# Activity-Driven Mascot Engine — Implementation Plan (Completed)

## Summary

This fork extends `page-mascot` (built on upstream `76a44ed` + PR #6 `8a10867`) into an activity-driven, SSR-safe, backward-compatible React mascot engine suitable for AI portfolio assistants and general web pages.

## Delivered Milestones

1. **Upstream PR #6 Verification & Compatibility**
   - Verified upstream PR #6 (`8a10867`: `feat: add reaction modes (cycle, random), customizable payoffs, and onReact callback`).
   - Preserved and exported `DIRECTIONS`, `REACTIONS`, `Direction`, `Reaction`, `mode` (`'escalate' | 'cycle' | 'random'`), `payoffs`, and `onReact`.
2. **Core Activity & Sequence Engine (`src/mascot.tsx`, `src/index.ts`)**
   - Added `MascotActivity` (`'idle' | 'thinking' | 'talking' | 'listening' | 'sleeping'`), `onActivityChange`, `activitySprites`, `indicators`, and full TypeScript exports.
   - Implemented single-timer `thinking`, `talking`, `listening`, and `sleeping` frame sequences plus `talkingConfig` (`fps`, `frames`, and external `audio` amplitude seam via `amplitude` or `getAmplitude`).
3. **Autonomous Idle Scheduler**
   - Implemented single one-shot randomized deadline scheduler honoring `blinkInterval`, `lookAroundInterval`, `yawnAfter`, `stretchAfter`, and `sleepAfter`.
   - Prevented consecutive duplicate look/idle actions, prevented re-render timer resets, paused on `visibilitychange`, woke on interaction, and honored `prefers-reduced-motion`.
4. **Cross-Platform Tooling & Lint Hygiene**
   - Replaced POSIX-only `cp`/`diff` scripts in `package.json` with cross-platform Node `fs` commands (`sync:skill`, `check:skill`).
   - Replaced `setState`-in-`useEffect` patterns with `useSyncExternalStore` (`prefers-reduced-motion`, `visibilitychange`) and derived state, achieving 0 errors and 0 warnings in `oxlint`.
5. **Documentation, Asset Spec, Example & Tests**
   - Delivered `architecture.md`, `API-design.md`, `asset-specification.md`, `testing-plan.md`, `README.md`, `examples/nextjs-assistant/MascotAssistant.tsx`, `tests/mascot.test.tsx`, and `tests/ssr.test.tsx`.

## Shipped Activity Artwork & Remaining Scope

- `fox` now includes a dedicated 3×3 activity sprite atlas (`characters/fox/activities.png` -> `public/mascots/fox-activities.webp`) wired into `examples/nextjs-assistant/MascotAssistant.tsx` and `site/mascots.ts`, providing bespoke mouth shapes (`mouth-closed`, `mouth-open`, `mouth-wide`), paw-on-chin thinking frames, listening arcs, and sleeping breathing frames aligned to `fox-directions.webp`.
- The remaining 51 shipped characters still include only `directions` and `reactions` 3×3 WebP sheets (1080×1080) and use the documented fallback poses, transforms, and inline indicators unless custom `activitySprites` are provided.
