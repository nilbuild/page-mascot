# Testing Plan — `page-mascot`

## Framework & Environment

- **Runner:** `vitest` (`^5.1.2`)
- **DOM / React Testing:** `@testing-library/react` (`^16.3.3`) with `jsdom` (`^31.2.0`)
- **SSR Verification:** `react-dom/server` (`renderToString`) under `@vitest-environment node`
- **Fake Timers:** `vi.useFakeTimers()` and `vi.advanceTimersByTime()` for deterministic timer, scheduler, and FPS verification
- **Static Checks:** `npm run typecheck` (`tsc -p tsconfig.json`), `npm run lint` (`oxlint`), `npm run check:skill`, `npm run build`, and `npm run build:site`

## Verification Matrix

### 1. Backward Compatibility & Public API Exports
- `DIRECTIONS` and `REACTIONS` arrays match the exact 9-item PR #6 tuples.
- `MascotProps`, `Direction`, `Reaction`, `MascotDirection`, `MascotReaction`, `MascotMode`, `MascotActivity`, `MascotIdleConfig`, `MascotTalkingConfig`, `MascotAudioConfig`, `MascotSpriteSheet`, `MascotActivitySprites` export cleanly from `src/index.ts`.
- Legacy props (`directions`, `reactions`, `size`, `className`, `label`) render with identical button semantics (`aria-label="Boop the <label>"`).

### 2. PR #6 Reaction System & Coexistence
- `mode="escalate"` (default): `blink` -> `120ms` payoff (`heart` -> `sparkle` -> `delighted`) -> `560ms` clear; 4 clicks within `1600ms` triggers `dizzy` for `1100ms`.
- Custom `payoffs` prop overrides escalate sequence.
- `mode="cycle"` steps sequentially through all 9 `REACTIONS`.
- `mode="random"` selects randomly from `REACTIONS` (tested with deterministic `Math.random` spy).
- `onReact` callback receives each non-null payoff and `'dizzy'`.
- Reactions during `thinking` and `talking` overlay cleanly and restore the active base activity upon completion.
- If controlled `activity` changes while a reaction is in progress, completion restores the **new** activity without reverting to the old one.

### 3. Controlled Activity States
- Transitions across `idle`, `thinking`, `talking`, `listening`, `sleeping`, and back to `idle`.
- Explicit controlled activities are never overridden by the autonomous idle scheduler.

### 4. Talking Animation & Audio Seam
- Default 4-step sequence (`mouth-closed` -> `mouth-open` -> `mouth-wide` -> `mouth-open`) advances at configurable `talkingConfig.fps`.
- Rapid activity switches cancel prior sequence timers and leave at most one active timer loop.
- Custom `activitySprites.talking` sprite sheets map frames to exact `background-image` and `background-position` coordinates.
- External `talkingConfig.audio` (`enabled: true`) maps pushed `amplitude` props and pulled `getAmplitude()` callbacks cleanly to `mouth-closed` / `mouth-open` / `mouth-wide` without microphone or audio dependencies.

### 5. Autonomous Idle Scheduler
- Randomized `blinkInterval` triggers `'blink'` and restores `'neutral'`.
- `lookAroundInterval` triggers `'look-left'` / `'look-right'` / `'look-up'` without repeating the same direction consecutively.
- `yawnAfter`, `stretchAfter`, and `sleepAfter` fire at configured inactivity thresholds.
- Uncontrolled `'sleeping'` notifies `onActivityChange('sleeping')` and wakes to `'idle'` (notifying `onActivityChange('idle')`) on user interaction.
- Meaningful user interaction resets inactivity; React re-renders with fresh inline `idleConfig` objects do **not** reset inactivity.
- `document.hidden = true` + `visibilitychange` pauses idle scheduling; returning to visible resumes safely without an immediate burst.
- `prefers-reduced-motion: reduce` suppresses autonomous idle actions, squash, and looping animation while retaining activity state attributes and feedback.
- Unmount and React `StrictMode` double-invocation clean up all timers and listeners without leaks.

### 6. SSR & Build Validation
- `renderToString(<Mascot ... />)` succeeds in a pure Node environment without `window` or `document`.
- `npm run test`, `npm run lint` (0 errors, 0 warnings), `npm run typecheck`, `npm run check:skill`, `npm run build`, and `npm run build:site` all succeed on Windows.
