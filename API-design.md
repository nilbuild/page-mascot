# API Design

## Public Exports (`src/index.ts`)

### Runtime Exports
- `Mascot` — React component
- `DIRECTIONS` — readonly 9-element direction tuple (`up-left` .. `down-right`) from PR #6
- `REACTIONS` — readonly 9-element reaction tuple (`blink` .. `delighted`) from PR #6

### Type Exports
- `Direction`, `MascotDirection` — union of `DIRECTIONS`
- `Reaction`, `MascotReaction` — union of `REACTIONS`
- `MascotMode` — `'escalate' | 'cycle' | 'random'`
- `MascotActivity` — `'idle' | 'thinking' | 'talking' | 'listening' | 'sleeping'`
- `MascotIdleAction` — `'blink' | 'look-left' | 'look-right' | 'look-up' | 'yawn' | 'stretch'`
- `MascotMouthFrame` — `'mouth-closed' | 'mouth-open' | 'mouth-wide'`
- `MascotFrameId` — union of all semantic frame IDs across activities
- `MascotIdleConfig`
- `MascotAudioConfig`
- `MascotTalkingConfig`
- `MascotSpriteSheet`
- `MascotActivitySprites`
- `MascotProps`

## PR #6 Reaction API Compatibility

Verified against upstream PR #6 (`8a10867` on `nilbuild/page-mascot`):

- `mode?: 'escalate' | 'cycle' | 'random'` (default `'escalate'`)
  - `'escalate'`: plays `'blink'` -> `120 ms` payoff from `payoffs` -> clears at `560 ms`; 4 rapid clicks within `1600 ms` trigger `'dizzy'` for `1100 ms`.
  - `'cycle'`: plays `'blink'` -> sequential next reaction from `REACTIONS` -> clears at `560 ms`.
  - `'random'`: plays `'blink'` -> random reaction from `REACTIONS` -> clears at `560 ms`.
- `payoffs?: readonly Reaction[]` — custom payoff rotation for `'escalate'` mode (default `['heart', 'sparkle', 'delighted']`; empty array falls back to default).
- `onReact?: (reaction: Reaction) => void` — called whenever a reaction expression plays (`chosen` payoff in all modes, plus `'dizzy'` on rapid escalation).

## Activity & Animation API

### `MascotProps` Additions

| Prop | Type | Default | Description |
|---|---|---|---|
| `activity` | `MascotActivity` | uncontrolled (`'idle'`) | Controlled activity state. Overrides idle scheduling when supplied. |
| `idleConfig` | `MascotIdleConfig` | `{ enabled: true, blinkInterval: [3, 7], lookAroundInterval: [10, 25], yawnAfter: 30, stretchAfter: 45, sleepAfter: 120 }` | Autonomous idle scheduler timings (seconds). |
| `talkingConfig` | `MascotTalkingConfig` | `{ fps: 8, frames: ['mouth-closed', 'mouth-open', 'mouth-wide', 'mouth-open'] }` | Talking frame sequence, FPS speed, and external audio seam (`MascotAudioConfig`). |
| `activitySprites` | `MascotActivitySprites` | `undefined` | Optional custom sprite sheets for `idle`, `thinking`, `talking`, `listening`, or `sleeping`. |
| `indicators` | `boolean` | `true` | Renders lightweight inline-styled activity badges when dedicated `activitySprites` frames are absent. |
| `onActivityChange` | `(activity: MascotActivity) => void` | `undefined` | Fired when uncontrolled internal activity transitions (e.g. `'idle'` -> `'sleeping'` on `sleepAfter`, or `'sleeping'` -> `'idle'` on user interaction). |

## Callback & Ownership Semantics

1. **Controlled `activity` is parent-owned:** Setting `activity="thinking"` or `activity="talking"` cancels idle timers and locks the mascot to that activity until the parent changes the prop.
2. **`onActivityChange` tracks internal uncontrolled transitions:** In uncontrolled mode (`activity === undefined`), `onActivityChange` fires on `'idle' -> 'sleeping'` and `'sleeping' -> 'idle'`. Controlled prop changes are not echoed back.
3. **Reactions coexist with activities:** Clicking/activating the mascot while `thinking` or `talking` overlays the transient reaction (`reaction !== null`) and restores the active `activity` once complete — including if `activity` changed mid-reaction.
4. **External audio seam (`talkingConfig.audio`):** When `audio.enabled` is `true`, mouth frames map from `audio.amplitude` (pushed prop) or `audio.getAmplitude()` (pulled per tick) scaled by `audio.sensitivity` (`< 0.15` closed, `< 0.5` open, `>= 0.5` wide). No microphone or audio library is bundled.

## Examples

### Controlled AI Assistant Flow
```tsx
<Mascot
  directions="/mascots/fox-directions.webp"
  reactions="/mascots/fox-reactions.webp"
  size={140}
  mode="cycle"
  activity={activity}
  talkingConfig={{ fps: 8 }}
  idleConfig={{ enabled: true, blinkInterval: [3, 7] }}
  onReact={(reaction) => console.log('reacted:', reaction)}
  onActivityChange={(next) => console.log('internal activity:', next)}
/>
```
