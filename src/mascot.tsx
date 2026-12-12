import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties } from 'react'

// -----------------------
// Public Constants & Types
// -----------------------

// oxlint-disable-next-line react/only-export-components
export const DIRECTIONS = [
  'up-left',
  'up',
  'up-right',
  'left',
  'center',
  'right',
  'down-left',
  'down',
  'down-right',
] as const

// oxlint-disable-next-line react/only-export-components
export const REACTIONS = [
  'blink',
  'heart',
  'sparkle',
  'surprised',
  'wink',
  'bashful',
  'sleepy',
  'dizzy',
  'delighted',
] as const

export type Direction = (typeof DIRECTIONS)[number]
export type Reaction = (typeof REACTIONS)[number]
export type MascotDirection = Direction
export type MascotReaction = Reaction
export type MascotMode = 'escalate' | 'cycle' | 'random'
export type MascotActivity = 'idle' | 'thinking' | 'talking' | 'listening' | 'sleeping'
export type MascotIdleAction = 'blink' | 'look-left' | 'look-right' | 'look-up' | 'yawn' | 'stretch'
export type MascotMouthFrame = 'mouth-closed' | 'mouth-open' | 'mouth-wide'

export type MascotFrameId =
  | 'neutral'
  | MascotIdleAction
  | 'thinking-1'
  | 'thinking-2'
  | MascotMouthFrame
  | 'listening-1'
  | 'listening-2'
  | 'sleeping-1'
  | 'sleeping-2'

export type MascotIdleConfig = {
  /** Enable or disable autonomous idle scheduling (default: true). */
  enabled?: boolean
  /** Randomized blink interval in seconds `[min, max]` (default: `[3, 7]`). */
  blinkInterval?: readonly [number, number]
  /** Randomized look-around interval in seconds `[min, max]` (default: `[10, 25]`). */
  lookAroundInterval?: readonly [number, number]
  /** Seconds of inactivity before yawning becomes eligible (default: `30`; `<= 0` disables). */
  yawnAfter?: number
  /** Seconds of inactivity before stretching becomes eligible (default: `45`; `<= 0` disables). */
  stretchAfter?: number
  /** Seconds of inactivity before entering sleep when `activity` is uncontrolled (default: `120`; `<= 0` disables). */
  sleepAfter?: number
}

export type MascotAudioConfig = {
  /** Enable external audio amplitude mapping for talking mouth frames. */
  enabled?: boolean
  /** Sensitivity multiplier applied to normalized amplitude `[0..1]` (default: `1`). */
  sensitivity?: number
  /** Current normalized audio amplitude `[0..1]` when pushed via props. */
  amplitude?: number
  /** Optional pull callback invoked per animation tick to sample amplitude without re-rendering. */
  getAmplitude?: () => number
}

export type MascotTalkingConfig = {
  /** Frames per second for talking animation playback (default: `8`). */
  fps?: number
  /** Ordered mouth frame sequence (default: `['mouth-closed', 'mouth-open', 'mouth-wide', 'mouth-open']`). */
  frames?: readonly MascotMouthFrame[]
  /** Optional external audio synchronization seam (no microphone or audio dependency). */
  audio?: MascotAudioConfig
}

export type MascotSpriteSheet = {
  /** Image URL or imported asset path for the activity sprite atlas. */
  src: string
  /** Grid dimensions `[columns, rows]` (default: `[3, 3]`). */
  grid?: readonly [number, number]
  /** Mapping from semantic frame IDs to 0-based row-major cell indices. */
  frames: Partial<Record<MascotFrameId, number>>
}

export type MascotActivitySprites = {
  idle?: MascotSpriteSheet
  thinking?: MascotSpriteSheet
  talking?: MascotSpriteSheet
  listening?: MascotSpriteSheet
  sleeping?: MascotSpriteSheet
}

export type MascotProps = {
  /** The 3x3 sheet of head directions. A served path, or an imported image. */
  directions: string
  /** The 3x3 sheet of expressions. */
  reactions: string
  /** Size of the mascot in pixels (width = height). */
  size?: number
  /** CSS class name applied to the root button. */
  className?: string
  /** What a screen reader calls it. */
  label?: string
  /**
   * Poke reaction mode:
   * - `'escalate'`: Original curve (blink -> payoffs, rapid spam -> dizzy)
   * - `'cycle'`: Sequentially plays through all 9 expressions on each click
   * - `'random'`: Randomly picks from all 9 expressions
   */
  mode?: MascotMode
  /** Custom payoffs for `'escalate'` mode (default: `['heart', 'sparkle', 'delighted']`). */
  payoffs?: readonly Reaction[]
  /** Callback fired when a reaction expression plays. */
  onReact?: (reaction: Reaction) => void
  /** Controlled activity mode. When supplied, parent owns activity and idle never overrides it. */
  activity?: MascotActivity
  /** Autonomous idle scheduler configuration. */
  idleConfig?: MascotIdleConfig
  /** Talking animation configuration (FPS, mouth sequence, optional external audio input). */
  talkingConfig?: MascotTalkingConfig
  /** Optional dedicated sprite sheets for activity frame sequences. */
  activitySprites?: MascotActivitySprites
  /** Render subtle inline activity indicators when dedicated activity sprites are absent (default: `true`). */
  indicators?: boolean
  /** Fired when the mascot's internal uncontrolled activity changes (e.g. `'idle'` <-> `'sleeping'`). */
  onActivityChange?: (activity: MascotActivity) => void
}

// -----------------------
// Internal Constants & Defaults
// -----------------------

// Clockwise from the right, matching atan2 with y pointing down.
const CLOCKWISE: Direction[] = [
  'right',
  'down-right',
  'down',
  'down-left',
  'left',
  'up-left',
  'up',
  'up-right',
]
const SECTOR = (Math.PI * 2) / CLOCKWISE.length
const HYSTERESIS = 0.12
const DEAD_ZONE = 70

const DEFAULT_PAYOFFS: readonly Reaction[] = ['heart', 'sparkle', 'delighted']
const BOOP_PAYOFF = 120
const BOOP_END = 560
const SQUASH_MS = 420
const DIZZY_AFTER = 4
const DIZZY_WINDOW = 1600
const DIZZY_END = 1100

const DEFAULT_BLINK_INTERVAL: readonly [number, number] = [3, 7]
const DEFAULT_LOOK_INTERVAL: readonly [number, number] = [10, 25]
const DEFAULT_YAWN_AFTER = 30
const DEFAULT_STRETCH_AFTER = 45
const DEFAULT_SLEEP_AFTER = 120

const IDLE_ACTION_HOLD_MS: Record<MascotIdleAction, number> = {
  blink: 160,
  'look-left': 1000,
  'look-right': 1000,
  'look-up': 900,
  yawn: 1100,
  stretch: 900,
}

const LOOK_ACTIONS: readonly MascotIdleAction[] = ['look-left', 'look-right', 'look-up']

const DEFAULT_TALKING_FRAMES: readonly MascotMouthFrame[] = [
  'mouth-closed',
  'mouth-open',
  'mouth-wide',
  'mouth-open',
]
const DEFAULT_TALKING_FPS = 8

const THINKING_FRAMES: readonly MascotFrameId[] = ['thinking-1', 'thinking-2']
const LISTENING_FRAMES: readonly MascotFrameId[] = ['listening-1', 'listening-2']
const SLEEPING_FRAMES: readonly MascotFrameId[] = ['sleeping-1', 'sleeping-2']

const SQUASH: Keyframe[] = [
  { transform: 'scale(1, 1)', easing: 'ease-in' },
  { transform: 'scale(1.10, 0.86)', offset: 0.18, easing: 'ease-out' },
  { transform: 'scale(0.95, 1.08)', offset: 0.45, easing: 'ease-in-out' },
  { transform: 'scale(1.03, 0.97)', offset: 0.72, easing: 'ease-in-out' },
  { transform: 'scale(1, 1)' },
]

const layer: CSSProperties = {
  position: 'absolute',
  inset: 0,
  backgroundSize: '300% 300%',
  backgroundRepeat: 'no-repeat',
}

// -----------------------
// Pure Helpers (Animation Engine / Scheduler)
// -----------------------

function gridCellStyle(index: number, cols = 3, rows = 3): CSSProperties {
  const safeCols = cols > 0 ? cols : 3
  const safeRows = rows > 0 ? rows : 3
  const col = index % safeCols
  const row = Math.floor(index / safeCols)
  const x = safeCols > 1 ? (col / (safeCols - 1)) * 100 : 0
  const y = safeRows > 1 ? (row / (safeRows - 1)) * 100 : 0
  return {
    backgroundSize: `${safeCols * 100}% ${safeRows * 100}%`,
    backgroundPosition: `${x}% ${y}%`,
  }
}

function wrap(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

function normalizeIntervalMs(
  range: readonly [number, number] | undefined,
  fallback: readonly [number, number],
): [number, number] | null {
  const rawMin = range ? range[0] : fallback[0]
  const rawMax = range ? range[1] : fallback[1]
  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    return [fallback[0] * 1000, fallback[1] * 1000]
  }
  if (rawMin <= 0 && rawMax <= 0) {
    return null
  }
  const low = Math.max(0.05, Math.min(rawMin, rawMax))
  const high = Math.max(low, Math.max(rawMin, rawMax))
  return [Math.round(low * 1000), Math.round(high * 1000)]
}

function normalizeThresholdMs(seconds: number | undefined, fallbackSeconds: number): number | null {
  if (seconds === undefined) {
    return fallbackSeconds * 1000
  }
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return null
  }
  return Math.max(50, Math.round(seconds * 1000))
}

function sampleIntervalMs(range: readonly [number, number]): number {
  const [min, max] = range
  if (max <= min) return min
  return Math.round(min + Math.random() * (max - min))
}

function normalizeFps(fps: number | undefined): number {
  if (fps === undefined || !Number.isFinite(fps)) return DEFAULT_TALKING_FPS
  return Math.min(60, Math.max(1, fps))
}

function amplitudeToMouthFrame(amplitude: number, sensitivity = 1): MascotMouthFrame {
  if (!Number.isFinite(amplitude) || !Number.isFinite(sensitivity)) {
    return 'mouth-closed'
  }
  const level = Math.max(0, Math.min(1, amplitude * Math.max(0, sensitivity)))
  if (level < 0.15) return 'mouth-closed'
  if (level < 0.5) return 'mouth-open'
  return 'mouth-wide'
}

type IdleCandidateKind = 'blink' | 'look' | 'yawn' | 'stretch'

function resolveIdleAction(
  kind: IdleCandidateKind,
  lastAction: MascotIdleAction | null,
): MascotIdleAction {
  if (kind === 'look') {
    const pool = LOOK_ACTIONS.filter((a) => a !== lastAction)
    const source = pool.length > 0 ? pool : LOOK_ACTIONS
    return source[Math.floor(Math.random() * source.length)]
  }
  return kind
}

function chooseIdleAction(
  dueKinds: readonly IdleCandidateKind[],
  lastAction: MascotIdleAction | null,
): MascotIdleAction {
  const priority: IdleCandidateKind[] = ['stretch', 'yawn', 'look', 'blink']
  const ordered = priority.filter((kind) => dueKinds.includes(kind))
  const candidates = ordered.map((kind) => resolveIdleAction(kind, lastAction))
  const nonRepeating = candidates.filter((action) => action !== lastAction)
  return nonRepeating[0] ?? candidates[0] ?? 'blink'
}

function getActivitySequence(
  activity: MascotActivity,
  talkingFrames: readonly MascotMouthFrame[],
  talkingFps: number,
): { frames: readonly MascotFrameId[]; intervalMs: number | null } {
  switch (activity) {
    case 'talking':
      return {
        frames: talkingFrames.length > 0 ? talkingFrames : DEFAULT_TALKING_FRAMES,
        intervalMs: Math.max(16, Math.round(1000 / talkingFps)),
      }
    case 'thinking':
      return { frames: THINKING_FRAMES, intervalMs: 900 }
    case 'listening':
      return { frames: LISTENING_FRAMES, intervalMs: 1000 }
    case 'sleeping':
      return { frames: SLEEPING_FRAMES, intervalMs: 1400 }
    case 'idle':
    default:
      return { frames: ['neutral'], intervalMs: null }
  }
}

function getActivityTransform(
  activity: MascotActivity,
  frame: MascotFrameId,
  reducedMotion: boolean,
): string | undefined {
  if (reducedMotion) return undefined
  if (activity === 'talking') {
    if (frame === 'mouth-open') return 'translateY(-1px) scale(1.02, 0.98)'
    if (frame === 'mouth-wide') return 'translateY(-2px) scale(1.04, 0.96)'
    return 'translateY(0px) scale(1, 1)'
  }
  if (activity === 'thinking') {
    return frame === 'thinking-1' ? 'rotate(-2deg) translateY(-1px)' : 'rotate(2deg) translateY(0px)'
  }
  if (activity === 'listening') {
    return frame === 'listening-1' ? 'rotate(2deg) scale(1.01, 1.01)' : 'rotate(0deg) scale(1, 1)'
  }
  if (activity === 'sleeping') {
    return frame === 'sleeping-2' ? 'scale(1.025, 0.975)' : 'scale(1, 1)'
  }
  if (frame === 'yawn') return 'scale(0.97, 1.05)'
  if (frame === 'stretch') return 'scale(0.95, 1.08)'
  return undefined
}

// -----------------------
// SSR-Safe External Subscriptions
// -----------------------

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

function getReducedMotionSnapshot() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function getFalseSnapshot() {
  return false
}

function subscribeVisibility(callback: () => void) {
  if (typeof document === 'undefined') {
    return () => {}
  }
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

function getVisibilitySnapshot() {
  if (typeof document === 'undefined') {
    return false
  }
  return document.hidden
}

// -----------------------
// Mascot Component
// -----------------------

export function Mascot(props: MascotProps) {
  const {
    directions,
    reactions,
    size = 140,
    className,
    label = 'mascot',
    mode = 'escalate',
    payoffs = DEFAULT_PAYOFFS,
    onReact,
    activity,
    idleConfig,
    talkingConfig,
    activitySprites,
    indicators = true,
    onActivityChange,
  } = props

  const buttonRef = useRef<HTMLButtonElement>(null)
  const squashRef = useRef<HTMLSpanElement>(null)
  const reactionTimersRef = useRef<number[]>([])
  const boopsRef = useRef({ count: 0, at: 0 })
  const cycleIndexRef = useRef(0)

  const [direction, setDirection] = useState<Direction>('center')
  const [reaction, setReaction] = useState<Reaction | null>(null)
  const [uncontrolledActivity, setUncontrolledActivity] = useState<'idle' | 'sleeping'>('idle')
  const [idleAction, setIdleAction] = useState<MascotIdleAction | null>(null)
  const [sequenceState, setSequenceState] = useState<{
    activity: MascotActivity
    index: number
  }>({ activity: activity ?? 'idle', index: 0 })
  const [polledMouthFrame, setPolledMouthFrame] = useState<MascotMouthFrame>('mouth-closed')

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getFalseSnapshot,
  )
  const isDocumentHidden = useSyncExternalStore(
    subscribeVisibility,
    getVisibilitySnapshot,
    getFalseSnapshot,
  )

  const isControlled = activity !== undefined
  const currentActivity: MascotActivity = activity ?? uncontrolledActivity

  // Keep latest callbacks/getters in refs to avoid effect churn or stale closures.
  const onReactRef = useRef(onReact)
  const onActivityChangeRef = useRef(onActivityChange)
  const getAmplitudeRef = useRef(talkingConfig?.audio?.getAmplitude)
  useEffect(() => {
    onReactRef.current = onReact
    onActivityChangeRef.current = onActivityChange
    getAmplitudeRef.current = talkingConfig?.audio?.getAmplitude
  }, [onReact, onActivityChange, talkingConfig?.audio?.getAmplitude])

  // Idle timing config normalized to primitives so object literal identity never resets timers.
  const idleEnabled = idleConfig?.enabled ?? true
  const blinkRangeMs = normalizeIntervalMs(idleConfig?.blinkInterval, DEFAULT_BLINK_INTERVAL)
  const lookRangeMs = normalizeIntervalMs(idleConfig?.lookAroundInterval, DEFAULT_LOOK_INTERVAL)
  const blinkMinMs = blinkRangeMs ? blinkRangeMs[0] : 0
  const blinkMaxMs = blinkRangeMs ? blinkRangeMs[1] : 0
  const lookMinMs = lookRangeMs ? lookRangeMs[0] : 0
  const lookMaxMs = lookRangeMs ? lookRangeMs[1] : 0
  const yawnAfterMs = normalizeThresholdMs(idleConfig?.yawnAfter, DEFAULT_YAWN_AFTER)
  const stretchAfterMs = normalizeThresholdMs(idleConfig?.stretchAfter, DEFAULT_STRETCH_AFTER)
  const sleepAfterMs = normalizeThresholdMs(idleConfig?.sleepAfter, DEFAULT_SLEEP_AFTER)

  // Talking config normalized to primitives.
  const talkingFps = normalizeFps(talkingConfig?.fps)
  const talkingFrames =
    talkingConfig?.frames && talkingConfig.frames.length > 0
      ? talkingConfig.frames
      : DEFAULT_TALKING_FRAMES
  const talkingFramesKey = talkingFrames.join('|')
  const audioEnabled = talkingConfig?.audio?.enabled ?? false
  const audioSensitivity = talkingConfig?.audio?.sensitivity ?? 1
  const audioAmplitudeProp = talkingConfig?.audio?.amplitude ?? 0
  const hasGetAmplitude = typeof talkingConfig?.audio?.getAmplitude === 'function'

  // Persistent scheduler refs (never reset on re-render).
  const idleTimerRef = useRef<number | null>(null)
  const idleGenerationRef = useRef(0)
  const lastInteractionAtRef = useRef<number | null>(null)
  const nextBlinkAtRef = useRef<number | null>(null)
  const nextLookAtRef = useRef<number | null>(null)
  const lastYawnAtRef = useRef<number | null>(null)
  const lastStretchAtRef = useRef<number | null>(null)
  const lastIdleActionRef = useRef<MascotIdleAction | null>(null)

  const activityTimerRef = useRef<number | null>(null)

  // ---- Meaningful Interaction Tracking ----

  const recordInteraction = useCallback(
    (wakeFromSleep: boolean) => {
      const now = Date.now()
      lastInteractionAtRef.current = now
      lastYawnAtRef.current = now
      lastStretchAtRef.current = now
      if (blinkMinMs > 0) {
        nextBlinkAtRef.current = now + sampleIntervalMs([blinkMinMs, blinkMaxMs])
      }
      if (lookMinMs > 0) {
        nextLookAtRef.current = now + sampleIntervalMs([lookMinMs, lookMaxMs])
      }
      if (wakeFromSleep && !isControlled) {
        setUncontrolledActivity((prev) => {
          if (prev === 'sleeping') {
            onActivityChangeRef.current?.('idle')
            return 'idle'
          }
          return prev
        })
      }
    },
    [blinkMinMs, blinkMaxMs, lookMinMs, lookMaxMs, isControlled],
  )

  // ---- Pointer Direction Tracking ----

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return
    }

    let sector = -1
    let pointer: { x: number; y: number } | null = null

    const aim = () => {
      const button = buttonRef.current
      if (!button || !pointer) {
        return
      }

      const box = button.getBoundingClientRect()
      const dx = pointer.x - (box.left + box.width / 2)
      const dy = pointer.y - (box.top + box.height / 2)

      if (Math.hypot(dx, dy) < DEAD_ZONE) {
        sector = -1
        setDirection('center')
        return
      }

      // Hold the current sector until the pointer is well past its edge.
      const angle = Math.atan2(dy, dx)
      if (sector !== -1 && Math.abs(wrap(angle - sector * SECTOR)) < SECTOR / 2 + HYSTERESIS) {
        return
      }

      sector = (Math.round(angle / SECTOR) + CLOCKWISE.length) % CLOCKWISE.length
      setDirection(CLOCKWISE[sector])
    }

    const onPointerMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
      aim()
      recordInteraction(true)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('scroll', aim, { passive: true })

    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('scroll', aim)
    }
  }, [recordInteraction])

  // ---- Reaction Timer Cleanup on Unmount ----

  useEffect(() => {
    return () => {
      reactionTimersRef.current.forEach(window.clearTimeout)
      reactionTimersRef.current = []
    }
  }, [])

  // ---- Autonomous Idle Scheduler (single one-shot timer) ----

  useEffect(() => {
    const clearIdleTimer = () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
      }
    }

    // Increment generation so any prior action hold becomes inert immediately.
    idleGenerationRef.current += 1
    const generation = idleGenerationRef.current

    if (
      currentActivity !== 'idle' ||
      reaction !== null ||
      reducedMotion ||
      isDocumentHidden ||
      !idleEnabled
    ) {
      clearIdleTimer()
      const resetTimer = window.setTimeout(() => {
        if (idleGenerationRef.current === generation) {
          setIdleAction((prev) => (prev === null ? prev : null))
        }
      }, 0)
      return () => {
        window.clearTimeout(resetTimer)
        clearIdleTimer()
      }
    }

    const now = Date.now()
    if (lastInteractionAtRef.current === null) {
      lastInteractionAtRef.current = now
    }
    if (lastYawnAtRef.current === null) {
      lastYawnAtRef.current = lastInteractionAtRef.current
    }
    if (lastStretchAtRef.current === null) {
      lastStretchAtRef.current = lastInteractionAtRef.current
    }

    // On start or visibility resume, ensure blink/look have fresh future delays.
    if (blinkMinMs > 0 && (nextBlinkAtRef.current === null || nextBlinkAtRef.current <= now)) {
      nextBlinkAtRef.current = now + sampleIntervalMs([blinkMinMs, blinkMaxMs])
    }
    if (lookMinMs > 0 && (nextLookAtRef.current === null || nextLookAtRef.current <= now)) {
      nextLookAtRef.current = now + sampleIntervalMs([lookMinMs, lookMaxMs])
    }

    const scheduleNext = () => {
      clearIdleTimer()
      if (idleGenerationRef.current !== generation) return

      const currentTime = Date.now()
      const lastInteraction = lastInteractionAtRef.current ?? currentTime
      const lastYawn = lastYawnAtRef.current ?? lastInteraction
      const lastStretch = lastStretchAtRef.current ?? lastInteraction

      const blinkDeadline =
        blinkMinMs > 0 ? (nextBlinkAtRef.current ?? currentTime + blinkMinMs) : Infinity
      const lookDeadline =
        lookMinMs > 0 ? (nextLookAtRef.current ?? currentTime + lookMinMs) : Infinity
      const yawnDeadline =
        yawnAfterMs !== null ? Math.max(lastInteraction, lastYawn) + yawnAfterMs : Infinity
      const stretchDeadline =
        stretchAfterMs !== null ? Math.max(lastInteraction, lastStretch) + stretchAfterMs : Infinity
      const sleepDeadline =
        !isControlled && sleepAfterMs !== null ? lastInteraction + sleepAfterMs : Infinity

      const nextDeadline = Math.min(
        blinkDeadline,
        lookDeadline,
        yawnDeadline,
        stretchDeadline,
        sleepDeadline,
      )

      if (!Number.isFinite(nextDeadline)) {
        return
      }

      const delay = Math.max(16, nextDeadline - currentTime)
      idleTimerRef.current = window.setTimeout(() => {
        if (idleGenerationRef.current !== generation) return

        const firedAt = Date.now()
        const interactionAt = lastInteractionAtRef.current ?? firedAt

        // Sleep threshold takes precedence when uncontrolled.
        if (!isControlled && sleepAfterMs !== null && firedAt >= interactionAt + sleepAfterMs) {
          setIdleAction(null)
          setUncontrolledActivity('sleeping')
          onActivityChangeRef.current?.('sleeping')
          return
        }

        const dueKinds: IdleCandidateKind[] = []
        if (blinkMinMs > 0 && firedAt >= (nextBlinkAtRef.current ?? Infinity)) {
          dueKinds.push('blink')
        }
        if (lookMinMs > 0 && firedAt >= (nextLookAtRef.current ?? Infinity)) {
          dueKinds.push('look')
        }
        if (
          yawnAfterMs !== null &&
          firedAt >= Math.max(interactionAt, lastYawnAtRef.current ?? interactionAt) + yawnAfterMs
        ) {
          dueKinds.push('yawn')
        }
        if (
          stretchAfterMs !== null &&
          firedAt >=
            Math.max(interactionAt, lastStretchAtRef.current ?? interactionAt) + stretchAfterMs
        ) {
          dueKinds.push('stretch')
        }

        if (dueKinds.length === 0) {
          scheduleNext()
          return
        }

        const chosen = chooseIdleAction(dueKinds, lastIdleActionRef.current)
        const holdMs = IDLE_ACTION_HOLD_MS[chosen]

        // Avoid starting a long idle gesture right across the sleep deadline.
        if (
          !isControlled &&
          sleepAfterMs !== null &&
          firedAt + holdMs > interactionAt + sleepAfterMs
        ) {
          const remainingToSleep = Math.max(16, interactionAt + sleepAfterMs - firedAt)
          idleTimerRef.current = window.setTimeout(() => {
            if (idleGenerationRef.current !== generation) return
            setIdleAction(null)
            setUncontrolledActivity('sleeping')
            onActivityChangeRef.current?.('sleeping')
          }, remainingToSleep)
          return
        }

        lastIdleActionRef.current = chosen
        setIdleAction(chosen)

        idleTimerRef.current = window.setTimeout(() => {
          if (idleGenerationRef.current !== generation) return
          const doneAt = Date.now()
          if (chosen === 'blink' || dueKinds.includes('blink')) {
            if (blinkMinMs > 0) {
              nextBlinkAtRef.current = doneAt + sampleIntervalMs([blinkMinMs, blinkMaxMs])
            }
          } else if (
            blinkMinMs > 0 &&
            nextBlinkAtRef.current !== null &&
            nextBlinkAtRef.current < doneAt + 250
          ) {
            nextBlinkAtRef.current = doneAt + Math.min(blinkMinMs, 250)
          }

          if (chosen.startsWith('look') || dueKinds.includes('look')) {
            if (lookMinMs > 0) {
              nextLookAtRef.current = doneAt + sampleIntervalMs([lookMinMs, lookMaxMs])
            }
          }
          if (chosen === 'yawn') {
            lastYawnAtRef.current = doneAt
          }
          if (chosen === 'stretch') {
            lastStretchAtRef.current = doneAt
          }

          setIdleAction(null)
          scheduleNext()
        }, holdMs)
      }, delay)
    }

    const clearStaleTimer = window.setTimeout(() => {
      if (idleGenerationRef.current === generation) {
        setIdleAction((prev) => (prev === null ? prev : null))
      }
    }, 0)

    scheduleNext()

    return () => {
      window.clearTimeout(clearStaleTimer)
      clearIdleTimer()
    }
  }, [
    currentActivity,
    isControlled,
    reaction,
    reducedMotion,
    isDocumentHidden,
    idleEnabled,
    blinkMinMs,
    blinkMaxMs,
    lookMinMs,
    lookMaxMs,
    yawnAfterMs,
    stretchAfterMs,
    sleepAfterMs,
  ])

  // ---- Centralized Activity Frame-Sequence Controller ----

  useEffect(() => {
    const clearActivityTimer = () => {
      if (activityTimerRef.current !== null) {
        window.clearTimeout(activityTimerRef.current)
        activityTimerRef.current = null
      }
    }

    if (currentActivity === 'idle' || reaction !== null || reducedMotion || isDocumentHidden) {
      clearActivityTimer()
      return clearActivityTimer
    }

    let cancelled = false

    // Talking with pull-based external audio amplitude sampler.
    if (currentActivity === 'talking' && audioEnabled) {
      if (!hasGetAmplitude) {
        clearActivityTimer()
        return clearActivityTimer
      }
      const tickMs = Math.max(16, Math.round(1000 / talkingFps))
      const pollAudio = () => {
        if (cancelled) return
        const amp = getAmplitudeRef.current ? getAmplitudeRef.current() : 0
        const nextFrame = amplitudeToMouthFrame(amp, audioSensitivity)
        setPolledMouthFrame((prev) => (prev === nextFrame ? prev : nextFrame))
        activityTimerRef.current = window.setTimeout(pollAudio, tickMs)
      }
      activityTimerRef.current = window.setTimeout(pollAudio, tickMs)
      return () => {
        cancelled = true
        clearActivityTimer()
      }
    }

    const framesList = talkingFramesKey.split('|').filter(Boolean) as MascotMouthFrame[]
    const sequence = getActivitySequence(currentActivity, framesList, talkingFps)
    if (sequence.intervalMs === null || sequence.frames.length <= 1) {
      clearActivityTimer()
      return clearActivityTimer
    }

    const intervalMs = sequence.intervalMs
    const frameCount = sequence.frames.length

    const step = () => {
      if (cancelled) return
      setSequenceState((prev) => ({
        activity: currentActivity,
        index: prev.activity === currentActivity ? (prev.index + 1) % frameCount : 1 % frameCount,
      }))
      activityTimerRef.current = window.setTimeout(step, intervalMs)
    }

    activityTimerRef.current = window.setTimeout(step, intervalMs)

    return () => {
      cancelled = true
      clearActivityTimer()
    }
  }, [
    currentActivity,
    reaction,
    reducedMotion,
    isDocumentHidden,
    talkingFps,
    talkingFramesKey,
    audioEnabled,
    audioSensitivity,
    hasGetAmplitude,
  ])

  // ---- Click / Keyboard Reaction Handler (PR #6 compatible) ----

  const boop = () => {
    reactionTimersRef.current.forEach(window.clearTimeout)
    reactionTimersRef.current = []
    setIdleAction(null)

    recordInteraction(true)

    const later = (ms: number, next: Reaction | null) => {
      reactionTimersRef.current.push(
        window.setTimeout(() => {
          setReaction(next)
          if (next) onReactRef.current?.(next)
        }, ms),
      )
    }

    const now = Date.now()
    const boops = boopsRef.current
    boops.count = now - boops.at < DIZZY_WINDOW ? boops.count + 1 : 1
    boops.at = now

    if (mode === 'cycle') {
      const chosen = REACTIONS[cycleIndexRef.current % REACTIONS.length]
      cycleIndexRef.current += 1
      setReaction('blink')
      later(BOOP_PAYOFF, chosen)
      later(BOOP_END, null)
    } else if (mode === 'random') {
      const randomIndex = Math.floor(Math.random() * REACTIONS.length)
      const chosen = REACTIONS[randomIndex]
      setReaction('blink')
      later(BOOP_PAYOFF, chosen)
      later(BOOP_END, null)
    } else {
      const effectivePayoffs = payoffs.length > 0 ? payoffs : DEFAULT_PAYOFFS
      if (boops.count >= DIZZY_AFTER) {
        boops.count = 0
        setReaction('dizzy')
        onReactRef.current?.('dizzy')
        later(DIZZY_END, null)
      } else {
        setReaction('blink')
        later(BOOP_PAYOFF, effectivePayoffs[(boops.count - 1) % effectivePayoffs.length])
        later(BOOP_END, null)
      }
    }

    if (reducedMotion) {
      return
    }

    if (typeof squashRef.current?.animate === 'function') {
      // Per-keyframe easing with the effect itself linear: an easing on the effect
      // would reinterpret every offset and front-load the whole bounce.
      squashRef.current.animate(SQUASH, { duration: SQUASH_MS, easing: 'linear' })
    }
  }

  // ---- Derived Visual State ----

  const activeIdleAction: MascotIdleAction | null =
    currentActivity === 'idle' &&
    reaction === null &&
    !reducedMotion &&
    !isDocumentHidden &&
    idleEnabled
      ? idleAction
      : null

  const sequence = getActivitySequence(currentActivity, talkingFrames, talkingFps)
  const effectiveSequenceIndex =
    sequenceState.activity === currentActivity ? sequenceState.index % sequence.frames.length : 0

  let activeFrame: MascotFrameId
  if (currentActivity === 'idle') {
    activeFrame = activeIdleAction ?? 'neutral'
  } else if (currentActivity === 'talking' && audioEnabled) {
    activeFrame = hasGetAmplitude
      ? polledMouthFrame
      : amplitudeToMouthFrame(audioAmplitudeProp, audioSensitivity)
  } else if (reducedMotion) {
    activeFrame = sequence.frames[0]
  } else {
    activeFrame = sequence.frames[effectiveSequenceIndex]
  }

  const customSheet = activitySprites?.[currentActivity]
  const customCellIndex = customSheet?.frames[activeFrame]
  const hasCustomFrame = customSheet !== undefined && customCellIndex !== undefined

  // Determine fallback image + cell when no custom sprite frame covers this frame.
  let fallbackSheetUrl = directions
  let fallbackCellIndex = DIRECTIONS.indexOf(direction)

  if (!hasCustomFrame) {
    if (currentActivity === 'idle') {
      if (activeIdleAction === 'blink') {
        fallbackSheetUrl = reactions
        fallbackCellIndex = REACTIONS.indexOf('blink')
      } else if (activeIdleAction === 'yawn') {
        fallbackSheetUrl = reactions
        fallbackCellIndex = REACTIONS.indexOf('sleepy')
      } else if (activeIdleAction === 'stretch') {
        fallbackSheetUrl = reactions
        fallbackCellIndex = REACTIONS.indexOf('delighted')
      } else if (activeIdleAction === 'look-left') {
        fallbackSheetUrl = directions
        fallbackCellIndex = DIRECTIONS.indexOf('left')
      } else if (activeIdleAction === 'look-right') {
        fallbackSheetUrl = directions
        fallbackCellIndex = DIRECTIONS.indexOf('right')
      } else if (activeIdleAction === 'look-up') {
        fallbackSheetUrl = directions
        fallbackCellIndex = DIRECTIONS.indexOf('up')
      }
    } else if (currentActivity === 'thinking') {
      fallbackSheetUrl = directions
      fallbackCellIndex =
        activeFrame === 'thinking-2' && !reducedMotion
          ? DIRECTIONS.indexOf('up-right')
          : DIRECTIONS.indexOf('up-left')
    } else if (currentActivity === 'talking') {
      fallbackSheetUrl = directions
      fallbackCellIndex = DIRECTIONS.indexOf('center')
    } else if (currentActivity === 'listening') {
      fallbackSheetUrl = directions
      fallbackCellIndex = DIRECTIONS.indexOf('center')
    } else if (currentActivity === 'sleeping') {
      fallbackSheetUrl = reactions
      fallbackCellIndex = REACTIONS.indexOf('sleepy')
    }
  }

  const baseSheetUrl = hasCustomFrame ? customSheet.src : fallbackSheetUrl
  const baseCellStyle = hasCustomFrame
    ? gridCellStyle(customCellIndex, customSheet.grid?.[0], customSheet.grid?.[1])
    : gridCellStyle(fallbackCellIndex)

  const activityTransform =
    reaction === null && !hasCustomFrame
      ? getActivityTransform(currentActivity, activeFrame, reducedMotion)
      : undefined

  const showFallbackIndicator =
    indicators && reaction === null && !hasCustomFrame && currentActivity !== 'idle'

  // Inline styles so the file drops into any project without a CSS framework.
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={boop}
      aria-label={`Boop the ${label}`}
      data-mascot-activity={currentActivity}
      data-mascot-frame={activeFrame}
      data-mascot-direction={direction}
      data-mascot-reaction={reaction ?? ''}
      className={className}
      style={{
        position: 'relative',
        display: 'block',
        flexShrink: 0,
        width: size,
        height: size,
        padding: 0,
        border: 0,
        background: 'transparent',
        appearance: 'none',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      <span
        ref={squashRef}
        style={{
          position: 'relative',
          display: 'block',
          width: '100%',
          height: '100%',
          transformOrigin: '50% 78%',
        }}
      >
        <span
          style={{
            position: 'relative',
            display: 'block',
            width: '100%',
            height: '100%',
            transform: activityTransform,
            transition: reducedMotion ? undefined : 'transform 110ms ease-out',
            opacity: reaction ? 0 : 1,
          }}
        >
          <span
            style={{
              ...layer,
              backgroundImage: `url(${baseSheetUrl})`,
              ...baseCellStyle,
            }}
          />
        </span>
        {/* Always mounted so the sheet is fetched up front, never on the first click. */}
        <span
          style={{
            ...layer,
            backgroundImage: `url(${reactions})`,
            ...gridCellStyle(REACTIONS.indexOf(reaction ?? 'blink')),
            opacity: reaction ? 1 : 0,
          }}
        />
        {showFallbackIndicator && currentActivity === 'thinking' && (
          <span
            aria-hidden="true"
            data-mascot-indicator="thinking"
            style={{
              position: 'absolute',
              top: '6%',
              right: '6%',
              display: 'flex',
              gap: Math.max(2, Math.round(size * 0.025)),
              padding: `${Math.max(2, Math.round(size * 0.025))}px ${Math.max(4, Math.round(size * 0.045))}px`,
              borderRadius: 999,
              background: 'rgba(17, 24, 39, 0.72)',
              pointerEvents: 'none',
            }}
          >
            {[0, 1, 2].map((dot) => {
              const active = !reducedMotion && effectiveSequenceIndex % 3 === dot
              const dotSize = Math.max(4, Math.round(size * 0.04))
              return (
                <span
                  key={dot}
                  style={{
                    width: dotSize,
                    height: dotSize,
                    borderRadius: '50%',
                    background: '#ffffff',
                    opacity: active ? 1 : 0.35,
                  }}
                />
              )
            })}
          </span>
        )}
        {showFallbackIndicator && currentActivity === 'talking' && (
          <span
            aria-hidden="true"
            data-mascot-indicator="talking"
            style={{
              position: 'absolute',
              bottom: '8%',
              right: '8%',
              display: 'flex',
              alignItems: 'flex-end',
              gap: Math.max(2, Math.round(size * 0.02)),
              padding: `${Math.max(2, Math.round(size * 0.025))}px ${Math.max(4, Math.round(size * 0.04))}px`,
              borderRadius: 999,
              background: 'rgba(17, 24, 39, 0.72)',
              pointerEvents: 'none',
            }}
          >
            {[0.45, 1, 0.65].map((ratio, bar) => {
              const level =
                activeFrame === 'mouth-wide' ? 1 : activeFrame === 'mouth-open' ? 0.65 : 0.25
              const maxBarH = Math.max(8, Math.round(size * 0.09))
              const barH = Math.max(3, Math.round(maxBarH * ratio * level))
              return (
                <span
                  key={bar}
                  style={{
                    width: Math.max(2, Math.round(size * 0.022)),
                    height: barH,
                    borderRadius: 2,
                    background: '#ffffff',
                    transition: reducedMotion ? undefined : 'height 70ms ease-out',
                  }}
                />
              )
            })}
          </span>
        )}
        {showFallbackIndicator && currentActivity === 'listening' && (
          <span
            aria-hidden="true"
            data-mascot-indicator="listening"
            style={{
              position: 'absolute',
              top: '8%',
              right: '8%',
              width: Math.max(8, Math.round(size * 0.08)),
              height: Math.max(8, Math.round(size * 0.08)),
              borderRadius: '50%',
              background: '#10b981',
              boxShadow:
                !reducedMotion && activeFrame === 'listening-1'
                  ? '0 0 0 4px rgba(16, 185, 129, 0.32)'
                  : '0 0 0 1px rgba(16, 185, 129, 0.2)',
              transition: reducedMotion ? undefined : 'box-shadow 250ms ease-out',
              pointerEvents: 'none',
            }}
          />
        )}
        {showFallbackIndicator && currentActivity === 'sleeping' && (
          <span
            aria-hidden="true"
            data-mascot-indicator="sleeping"
            style={{
              position: 'absolute',
              top: '4%',
              right: '8%',
              fontFamily: 'monospace',
              fontWeight: 700,
              fontSize: Math.max(10, Math.round(size * 0.1)),
              lineHeight: 1,
              color: '#475569',
              transform:
                !reducedMotion && activeFrame === 'sleeping-2'
                  ? 'translateY(-3px)'
                  : 'translateY(0px)',
              transition: reducedMotion ? undefined : 'transform 450ms ease-in-out',
              pointerEvents: 'none',
            }}
          >
            zZ
          </span>
        )}
      </span>
    </button>
  )
}
