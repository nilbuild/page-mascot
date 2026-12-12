# Architecture

## Overview

`page-mascot` separates **activity state**, **transient reactions**, **animation sequences**, and **sprite rendering** inside a zero-dependency, SSR-safe React component (`src/mascot.tsx`) whose standalone single-file copy lives at `skills/page-mascot/mascot.tsx`.

## Layered Responsibilities

```
Parent Props (activity?, mode?, payoffs?, idleConfig?, talkingConfig?, activitySprites?)
   │
   ├── Activity Ownership
   │     controlled `activity` prop ?? uncontrolled `idle` / `sleeping` state
   │
   ├── Idle Scheduler (single one-shot timeout, only when active === 'idle' and no reaction)
   │     blink | look-left | look-right | look-up | yawn | stretch -> sleepAfter
   │
   ├── Sequence Controller (single one-shot recursive timer per active loop)
   │     talking (FPS or audio amplitude) | thinking | listening | sleeping
   │
   ├── Reaction Controller (PR #6 compatible overlay)
   │     escalate | cycle | random + payoffs + rapid dizzy + onReact
   │
   └── Sprite & Fallback Renderer
         activitySprites[activity][frame] -> fallback 2-sheet cell + transform + optional indicator
```

## Precedence & Interruption Rules

1. **Controlled `activity` overrides idle scheduling:** Non-idle activities (`thinking`, `talking`, `listening`, `sleeping`) immediately cancel idle timers and suppress autonomous sleep/idle gestures.
2. **Reactions overlay base visuals without mutating activity:** While `reaction !== null`, the `reactions` sheet layer has `opacity: 1` and the base layer has `opacity: 0`. When the reaction finishes, whichever `currentActivity` is currently active is restored immediately.
3. **Single active timer per controller:** The idle scheduler holds at most one `idleTimerRef` timeout; the sequence controller holds at most one `activityTimerRef` timeout. Rapid prop changes cancel prior timeouts cleanly.
4. **No `setState` inside `useEffect` bodies or render-time ref reads:** `prefers-reduced-motion` and `document.hidden` use `useSyncExternalStore` with SSR server snapshots (`false`), giving zero `oxlint` hook/lifecycle warnings and hydration safety.
5. **Visibility & Reduced Motion:**
   - Hidden tabs (`document.hidden === true`) cancel active scheduler/sequence timers and resume cleanly with fresh delays on return.
   - `prefers-reduced-motion: reduce` disables autonomous idle actions, frame-loop advancement, CSS motion transforms, and click squash animation while keeping semantic state attributes (`data-mascot-activity`, `data-mascot-frame`, `data-mascot-reaction`) and click reactions functional.

## Build & Skill Mirror

- `src/mascot.tsx` is self-contained (React-only, inline styles) so `npm run sync:skill` copies it byte-for-byte to `skills/page-mascot/mascot.tsx`.
- Both `sync:skill` and `check:skill` use Node `fs` scripts in `package.json`, making builds cross-platform on Windows, macOS, and Linux.
