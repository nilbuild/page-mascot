<img src=".github/fox.png" width="160" alt="">

# page-mascot

An interactive, activity-driven React mascot that watches the cursor, reacts when poked, runs autonomous idle behaviors, and animates across `idle`, `thinking`, `talking`, `listening`, and `sleeping` states.

**[See the fifty-two &rarr;](https://koboyo.com/page-mascot)**

## Install

```bash
npm i page-mascot
```

Peer dependency: `react >= 18`.

## Basic Usage

Pick a character on the [demo page](https://koboyo.com/page-mascot) and download its two sheets into `public/mascots`, then render `<Mascot />`:

```tsx
import { Mascot } from 'page-mascot'

export function HeaderMascot() {
  return (
    <Mascot
      directions="/mascots/fox-directions.webp"
      reactions="/mascots/fox-reactions.webp"
      size={140}
      label="fox"
    />
  )
}
```

Paths can be served static URLs or imported assets.

## Reaction API (PR #6 Compatible)

Clicking or activating the mascot button plays a transient expression from the `reactions` sheet (`DIRECTIONS` and `REACTIONS` are exported alongside `Direction`, `Reaction`, and `MascotMode`):

```tsx
import { Mascot, REACTIONS, type Reaction } from 'page-mascot'

<Mascot
  directions="/mascots/fox-directions.webp"
  reactions="/mascots/fox-reactions.webp"
  mode="cycle" // 'escalate' (default) | 'cycle' | 'random'
  payoffs={['wink', 'heart', 'sparkle']} // custom escalation payoffs
  onReact={(reaction: Reaction) => console.log('reacted:', reaction)}
/>
```

- **`escalate`** (default): plays `blink` then rotates through `payoffs` (default `['heart', 'sparkle', 'delighted']`). Four rapid clicks within `1600ms` trigger `dizzy`.
- **`cycle`**: steps sequentially through all 9 `REACTIONS`.
- **`random`**: selects a random expression from `REACTIONS`.
- **Activity coexistence**: reactions overlay any active `activity` (`thinking`, `talking`, etc.) and restore the current activity when finished.

## Activity API

Drive the mascot from an AI chat UI, voice assistant, or app state using the controlled `activity` prop (`MascotActivity = 'idle' | 'thinking' | 'talking' | 'listening' | 'sleeping'`):

```tsx
import { useState } from 'react'
import { Mascot, type MascotActivity } from 'page-mascot'

export function AssistantAvatar() {
  const [activity, setActivity] = useState<MascotActivity>('idle')

  return (
    <Mascot
      directions="/mascots/fox-directions.webp"
      reactions="/mascots/fox-reactions.webp"
      activity={activity}
      onActivityChange={(next) => console.log('internal activity:', next)}
    />
  )
}
```

When `activity` is supplied, the parent owns the state and autonomous idle scheduling never overrides non-idle activities. When `activity` is omitted, the mascot starts in `'idle'` and notifies `onActivityChange` if inactivity puts it to `'sleeping'` or interaction wakes it back to `'idle'`.

## Idle Configuration

Configure autonomous idle actions with `idleConfig` (`MascotIdleConfig`):

```tsx
<Mascot
  directions="/mascots/fox-directions.webp"
  reactions="/mascots/fox-reactions.webp"
  idleConfig={{
    enabled: true,
    blinkInterval: [3, 7],       // seconds [min, max]
    lookAroundInterval: [10, 25], // seconds [min, max]
    yawnAfter: 30,               // seconds of inactivity (<= 0 disables)
    stretchAfter: 45,            // seconds of inactivity (<= 0 disables)
    sleepAfter: 120,             // seconds before sleeping when uncontrolled (<= 0 disables)
  }}
/>
```

- Uses a single one-shot randomized timer (no `setInterval`).
- Avoids repeating the exact same look/idle action consecutively.
- Resets inactivity on clicks and pointer movement, not on React re-renders.
- Pauses automatically when `document.hidden` is `true` and resumes safely when visible.

## Talking Animation

`activity="talking"` drives a looping mouth frame sequence (`['mouth-closed', 'mouth-open', 'mouth-wide', 'mouth-open']` by default) with configurable FPS and an optional external audio amplitude seam (`MascotAudioConfig`):

```tsx
<Mascot
  directions="/mascots/fox-directions.webp"
  reactions="/mascots/fox-reactions.webp"
  activity="talking"
  talkingConfig={{
    fps: 10,
    frames: ['mouth-closed', 'mouth-open', 'mouth-wide', 'mouth-open'],
    audio: {
      enabled: false,
      sensitivity: 1.2,
      // Push amplitude [0..1] or supply a pull getter sampled on each tick:
      // getAmplitude: () => currentRmsVolume,
    },
  }}
/>
```

The component does **not** access the microphone or bundle any audio dependency. Without custom mouth artwork in `activitySprites.talking`, it cycles semantic `data-mascot-frame` states with subtle cadence motion and speech bars (`indicators={false}` hides indicators).

## Thinking Animation

`activity="thinking"` enters a looping contemplative sequence (`thinking-1` / `thinking-2`) with subtle head tilt and animated thought dots (when `indicators` is enabled and no custom `activitySprites.thinking` sheet is provided). Autonomous idle actions never interrupt thinking.

## Listening and Sleeping States

- **`listening`**: attentive pose (`listening-1` / `listening-2`) with a subtle listening indicator until the parent switches state.
- **`sleeping`**: closed/sleepy eyes (`sleeping-1` / `sleeping-2`), calm breathing cadence, and floating `zZ` indicator. Entered via `activity="sleeping"` or after `idleConfig.sleepAfter` seconds of inactivity in uncontrolled mode (wakes smoothly on user interaction).

## Next.js Integration

`page-mascot` avoids reading `window` or `document` during render, making it safe for Next.js SSR and App Router Client Components (`'use client'`).

See the complete provider-independent streaming & voice example at [examples/nextjs-assistant/MascotAssistant.tsx](examples/nextjs-assistant/MascotAssistant.tsx), demonstrating:
- `idle -> thinking -> talking (first streamed token) -> idle`
- `listening -> thinking -> talking -> idle` for voice input
- `AbortController` cancellation, error recovery, unmount cleanup, and manual overrides

## Custom Sprite Atlases

All 52 built-in characters ship as two `1080×1080` WebP 3×3 sheets (`360×360` cells) for `directions` and `reactions`. `fox` also includes a dedicated `1080×1080` 3×3 activity sheet (`public/mascots/fox-activities.webp`) covering talking mouth shapes, thinking paw-on-chin + thought bubbles, listening waves, and sleeping breathing frames; the other 51 characters use built-in fallback poses and indicators unless you pass custom sheets via `activitySprites`:

```tsx
<Mascot
  directions="/mascots/fox-directions.webp"
  reactions="/mascots/fox-reactions.webp"
  activity={activity}
  activitySprites={{
    talking: {
      src: '/mascots/fox-activities.webp',
      grid: [3, 3],
      frames: { 'mouth-closed': 0, 'mouth-open': 1, 'mouth-wide': 2 },
    },
    thinking: {
      src: '/mascots/fox-activities.webp',
      grid: [3, 3],
      frames: { 'thinking-1': 3, 'thinking-2': 4 },
    },
    listening: {
      src: '/mascots/fox-activities.webp',
      grid: [3, 3],
      frames: { 'listening-1': 5, 'listening-2': 6 },
    },
    sleeping: {
      src: '/mascots/fox-activities.webp',
      grid: [3, 3],
      frames: { 'sleeping-1': 7, 'sleeping-2': 8 },
    },
  }}
/>
```

Full dimensions, cell ordering, alignment, and validation rules are documented in [asset-specification.md](asset-specification.md).

You can also generate new 2-sheet characters using the agent skill (`skills/page-mascot/SKILL.md`):

```bash
npx skills add nilbuild/page-mascot --skill page-mascot --global --yes
```

## Accessibility and Reduced Motion

- Renders as a native `<button type="button">` with `aria-label="Boop the <label>"`, supporting pointer click and keyboard activation (`Enter` / `Space`).
- Decorative indicators carry `aria-hidden="true"`.
- Subscribes to `(prefers-reduced-motion: reduce)` via `useSyncExternalStore`: when enabled, autonomous idle motion, looping frame advances, transforms, and click squash are suppressed while activity state and click reactions remain intact.

## Browser Compatibility

Tested in modern evergreen browsers (Chrome, Edge, Firefox, Safari) and React 18/19 (`StrictMode` and SSR `renderToString` compatible). Pointer head-tracking activates only on devices matching `(hover: hover) and (pointer: fine)`; touch devices still support tap reactions and all activity/idle states.

## Migration Guide

Upgrading from `0.1.0` or PR #6 requires **no breaking changes**:
- Existing `<Mascot directions="..." reactions="..." />` calls behave identically (`size = 140`, `label = 'mascot'`, `mode = 'escalate'`).
- Existing PR #6 props (`mode`, `payoffs`, `onReact`) and exports (`DIRECTIONS`, `REACTIONS`, `Direction`, `Reaction`) continue to work unchanged.
- To opt out of default autonomous idle actions for strictly static behavior, pass `idleConfig={{ enabled: false }}`.
- To adopt AI assistant states, add controlled `activity`, `talkingConfig`, and optional `activitySprites`.

## Props Reference

| prop | default | description |
| --- | --- | --- |
| `directions` | required | Path or imported URL for the 3×3 head-directions sheet |
| `reactions` | required | Path or imported URL for the 3×3 expressions sheet |
| `size` | `140` | Width and height in px |
| `label` | `'mascot'` | Accessible button name (`Boop the <label>`) |
| `className` | | CSS class applied to the root `<button>` |
| `mode` | `'escalate'` | Click reaction mode: `'escalate'`, `'cycle'`, or `'random'` |
| `payoffs` | `['heart', 'sparkle', 'delighted']` | Custom payoff reactions used in `'escalate'` mode |
| `onReact` | | Callback fired when a reaction expression plays |
| `activity` | | Controlled activity: `'idle' \| 'thinking' \| 'talking' \| 'listening' \| 'sleeping'` |
| `idleConfig` | see Idle Configuration | Autonomous idle intervals & thresholds |
| `talkingConfig` | `{ fps: 8 }` | Talking frame sequence, FPS, and `audio` amplitude seam |
| `activitySprites` | | Optional custom sprite sheets per activity |
| `indicators` | `true` | Show subtle inline badges when custom activity sheets are absent |
| `onActivityChange` | | Callback fired on uncontrolled internal `idle <-> sleeping` transitions |

## License

MIT © [Kamran Ahmed](https://kamran.fyi)
