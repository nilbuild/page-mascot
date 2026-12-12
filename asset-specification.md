# Asset Specification — Activity-Driven Mascot

## Current Shipped Sprite Format

All 52 shipped characters in `public/mascots/` (and `site/mascots` build output) consist of **two 3×3 WebP atlases**:

| Sheet | Dimensions | Cell Size | Alpha | Cell Order (row-major `0..8`) |
|---|---|---|---|---|
| `<name>-directions.webp` | `1080×1080` | `360×360` | Real RGBA alpha | `up-left`, `up`, `up-right`, `left`, `center`, `right`, `down-left`, `down`, `down-right` |
| `<name>-reactions.webp` | `1080×1080` | `360×360` | Real RGBA alpha | `blink`, `heart`, `sparkle`, `surprised`, `wink`, `bashful`, `sleepy`, `dizzy`, `delighted` |

Because most characters ship with static directions and 9 click expressions, they do **not** include dedicated mouth-shape cycles, hand-on-chin thinking poses, or breathing frames. `fox` ships with a dedicated 3×3 `fox-activities.webp` sheet (`characters/fox/activities.png` -> `public/mascots/fox-activities.webp`) covering all 9 activity frames; for all other characters, the runtime engine renders explicit fallback visuals (plus optional inline indicators) until dedicated activity sheets are supplied via `activitySprites`.

### Shipped `fox-activities.webp` Layout (`1080×1080`, `360×360` cells)

| Cell Index | Frame ID | Visual Brief |
|---|---|---|
| `0` | `mouth-closed` | Centered fox, neutral closed smile |
| `1` | `mouth-open` | Centered fox, small rounded speech mouth |
| `2` | `mouth-wide` | Centered fox, wide open talking mouth with tongue |
| `3` | `thinking-1` | `up-left` thoughtful gaze, fox paw at chin, 2 thought dots |
| `4` | `thinking-2` | Subtle head tilt, paw at chin, 2 dots + thought cloud |
| `5` | `listening-1` | Attentive head tilt, emerald listening arcs |
| `6` | `listening-2` | Attentive upright pose, expanded listening arcs |
| `7` | `sleeping-1` | Closed sleeping eyes, small floating `z` |
| `8` | `sleeping-2` | Closed sleeping eyes, chest inhale rise, `z Z` |

---

## Optional Activity Sprite Atlases (`activitySprites`)

`Mascot` accepts an optional `activitySprites` prop (`MascotActivitySprites`) mapping any subset of `idle`, `thinking`, `talking`, `listening`, or `sleeping` to a `MascotSpriteSheet`:

```ts
export type MascotSpriteSheet = {
  src: string
  grid?: readonly [number, number] // [columns, rows], default [3, 3]
  frames: Partial<Record<MascotFrameId, number>>
}
```

### Standard Cell & Layout Rules

1. **Cell dimensions:** `360×360` px per cell (matching the existing `directions` and `reactions` atlases; e.g. `1080×360` for a `[3, 1]` strip or `1080×1080` for a `[3, 3]` grid).
2. **Format & alpha:** WebP (or PNG) with real transparent background (`alpha = 0` outside character + symbols), zero checkerboard, zero edge bleed between neighboring cells.
3. **Anchor & alignment:** Reuse the shoulder/bottom anchor conventions from `skills/page-mascot/scripts/build.py` (`BOTTOM_ANCHOR = 0.93`, shoulder alignment) so switching between `directions`, `reactions`, and any `activitySprites` sheet never causes the character's torso to jump.
4. **No invented paths:** `Mascot` never guesses or fetches unconfigured URLs. Only URLs explicitly passed via `activitySprites` are referenced.

---

## Semantic Frame IDs (`MascotFrameId`)

| Activity | Frame ID | Required / Optional | Timing / Loop Behavior | Fallback When Custom Frame Absent |
|---|---|---|---|---|
| `idle` | `neutral` | Required base | Static default | `directions` cursor-tracking cell |
| `idle` | `blink` | Optional | 160 ms one-shot hold | `reactions` cell `0` (`blink`) |
| `idle` | `look-left` | Optional | 1000 ms one-shot hold | `directions` cell `3` (`left`) |
| `idle` | `look-right` | Optional | 1000 ms one-shot hold | `directions` cell `5` (`right`) |
| `idle` | `look-up` | Optional | 900 ms one-shot hold | `directions` cell `1` (`up`) |
| `idle` | `yawn` | Optional | 1100 ms one-shot hold | `reactions` cell `6` (`sleepy`) + vertical stretch transform |
| `idle` | `stretch` | Optional | 900 ms one-shot hold | `reactions` cell `8` (`delighted`) + stretch transform |
| `thinking` | `thinking-1` | Recommended | 900 ms loop step 1 | `directions` `up-left` + subtle tilt + thought dots indicator |
| `thinking` | `thinking-2` | Recommended | 900 ms loop step 2 | `directions` `up-right` + subtle tilt + thought dots indicator |
| `talking` | `mouth-closed` | Required for talking art | `1000 / fps` ms (or amplitude `< 0.15`) | `directions` `center` + cadence transform + mouth bar indicator |
| `talking` | `mouth-open` | Required for talking art | `1000 / fps` ms (or amplitude `0.15..0.5`) | `directions` `center` + cadence transform + mouth bar indicator |
| `talking` | `mouth-wide` | Required for talking art | `1000 / fps` ms (or amplitude `>= 0.5`) | `directions` `center` + cadence transform + mouth bar indicator |
| `listening` | `listening-1` | Recommended | 1000 ms loop step 1 | `directions` `center` + attentive tilt + listening dot indicator |
| `listening` | `listening-2` | Recommended | 1000 ms loop step 2 | `directions` `center` + neutral tilt + listening dot indicator |
| `sleeping` | `sleeping-1` | Recommended | 1400 ms loop step 1 | `reactions` `sleepy` + breathing base + `zZ` indicator |
| `sleeping` | `sleeping-2` | Recommended | 1400 ms loop step 2 | `reactions` `sleepy` + breathing inhale transform + `zZ` indicator |

---

## Talking Strip Example (`[3, 1]` = `1080×360` WebP)

| Cell Index | Frame ID | Visual Brief |
|---|---|---|
| `0` | `mouth-closed` | Head centered, relaxed mouth closed, neutral eyes |
| `1` | `mouth-open` | Same head/body anchor, mouth slightly parted in mid-speech |
| `2` | `mouth-wide` | Same head/body anchor, mouth open wide for vowel emphasis |

Default playback sequence: `['mouth-closed', 'mouth-open', 'mouth-wide', 'mouth-open']` at `8` FPS (`125` ms per frame).

## Pre-Release Asset Validation Checklist

When new artwork is added for a character:

1. Verify dimensions equal `grid[0] * 360` by `grid[1] * 360`.
2. Verify true alpha channel (`RGBA`) and zero edge-bleed (`skills/page-mascot/scripts/verify.py` / `screen.py` rules).
3. Verify zero torso jump across `directions[center]`, `reactions[blink]`, and every frame in `activitySprites`.
4. Confirm every mapped index in `frames` is within `0 .. (cols * rows - 1)`.
