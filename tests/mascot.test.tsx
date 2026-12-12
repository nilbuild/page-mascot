import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DIRECTIONS,
  Mascot,
  REACTIONS,
  type MascotActivity,
  type Reaction,
} from '../src/index.js'

const BASE_PROPS = {
  directions: '/mascots/fox-directions.webp',
  reactions: '/mascots/fox-reactions.webp',
}

function attr(el: Element, name: string) {
  return el.getAttribute(name)
}

function mockMatchMedia({
  reducedMotion = false,
  finePointer = true,
}: {
  reducedMotion?: boolean
  finePointer?: boolean
} = {}) {
  const listeners = new Map<string, Set<(e: MediaQueryListEvent) => void>>()

  const stub = vi.fn((query: string): MediaQueryList => {
    const isReduced = query.includes('prefers-reduced-motion')
    const isFine = query.includes('pointer: fine')
    const matches = isReduced ? reducedMotion : isFine ? finePointer : false

    if (!listeners.has(query)) {
      listeners.set(query, new Set())
    }

    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: (_type: string, cb: EventListenerOrEventListenerObject) => {
        if (typeof cb === 'function') {
          listeners.get(query)?.add(cb as (e: MediaQueryListEvent) => void)
        }
      },
      removeEventListener: (_type: string, cb: EventListenerOrEventListenerObject) => {
        if (typeof cb === 'function') {
          listeners.get(query)?.delete(cb as (e: MediaQueryListEvent) => void)
        }
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    }
  })

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: stub,
  })

  return {
    setReducedMotion(next: boolean) {
      reducedMotion = next
      const q = '(prefers-reduced-motion: reduce)'
      const event = { matches: next, media: q } as MediaQueryListEvent
      listeners.get(q)?.forEach((cb) => cb(event))
    },
  }
}

function setDocumentHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('Mascot', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockMatchMedia()
    setDocumentHidden(false)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('Backward compatibility & public exports', () => {
    it('exports PR #6 constants and types from package entry', () => {
      expect(DIRECTIONS).toEqual([
        'up-left',
        'up',
        'up-right',
        'left',
        'center',
        'right',
        'down-left',
        'down',
        'down-right',
      ])
      expect(REACTIONS).toEqual([
        'blink',
        'heart',
        'sparkle',
        'surprised',
        'wink',
        'bashful',
        'sleepy',
        'dizzy',
        'delighted',
      ])
    })

    it('renders legacy props with accessible button semantics', () => {
      render(<Mascot {...BASE_PROPS} size={160} label="fox" className="custom-mascot" />)
      const button = screen.getByRole('button', { name: 'Boop the fox' })
      expect(button.classList.contains('custom-mascot')).toBe(true)
      expect(button.style.width).toBe('160px')
      expect(button.style.height).toBe('160px')
      expect(attr(button, 'data-mascot-activity')).toBe('idle')
      expect(attr(button, 'data-mascot-frame')).toBe('neutral')
    })
  })

  describe('PR #6 reaction system', () => {
    it('supports default escalate mode with rapid-click dizzy', () => {
      const onReact = vi.fn<(r: Reaction) => void>()
      render(<Mascot {...BASE_PROPS} onReact={onReact} idleConfig={{ enabled: false }} />)
      const button = screen.getByRole('button')

      // Click 1 -> blink -> heart -> null
      fireEvent.click(button)
      expect(attr(button, 'data-mascot-reaction')).toBe('blink')
      act(() => {
        vi.advanceTimersByTime(120)
      })
      expect(attr(button, 'data-mascot-reaction')).toBe('heart')
      expect(onReact).toHaveBeenCalledWith('heart')
      act(() => {
        vi.advanceTimersByTime(440)
      })
      expect(attr(button, 'data-mascot-reaction')).toBe('')

      // Rapid clicks 1, 2, 3, 4 within 1600ms -> dizzy on 4th
      fireEvent.click(button)
      fireEvent.click(button)
      fireEvent.click(button)
      expect(attr(button, 'data-mascot-reaction')).toBe('dizzy')
      expect(onReact).toHaveBeenCalledWith('dizzy')
      act(() => {
        vi.advanceTimersByTime(1100)
      })
      expect(attr(button, 'data-mascot-reaction')).toBe('')
    })

    it('supports custom payoffs in escalate mode', () => {
      const onReact = vi.fn()
      render(
        <Mascot
          {...BASE_PROPS}
          payoffs={['wink', 'bashful']}
          onReact={onReact}
          idleConfig={{ enabled: false }}
        />,
      )
      const button = screen.getByRole('button')

      fireEvent.click(button)
      act(() => {
        vi.advanceTimersByTime(120)
      })
      expect(attr(button, 'data-mascot-reaction')).toBe('wink')

      act(() => {
        vi.advanceTimersByTime(500)
      })

      fireEvent.click(button)
      act(() => {
        vi.advanceTimersByTime(120)
      })
      expect(attr(button, 'data-mascot-reaction')).toBe('bashful')
      expect(onReact).toHaveBeenNthCalledWith(1, 'wink')
      expect(onReact).toHaveBeenNthCalledWith(2, 'bashful')
    })

    it('supports cycle mode sequentially through all 9 reactions', () => {
      const seen: Reaction[] = []
      render(
        <Mascot
          {...BASE_PROPS}
          mode="cycle"
          onReact={(r) => seen.push(r)}
          idleConfig={{ enabled: false }}
        />,
      )
      const button = screen.getByRole('button')

      for (let i = 0; i < REACTIONS.length; i += 1) {
        fireEvent.click(button)
        act(() => {
          vi.advanceTimersByTime(560)
        })
      }

      expect(seen).toEqual([...REACTIONS])
    })

    it('supports random mode using REACTIONS', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5) // index 4 => 'wink'
      const onReact = vi.fn()
      render(
        <Mascot
          {...BASE_PROPS}
          mode="random"
          onReact={onReact}
          idleConfig={{ enabled: false }}
        />,
      )
      const button = screen.getByRole('button')

      fireEvent.click(button)
      act(() => {
        vi.advanceTimersByTime(120)
      })
      expect(onReact).toHaveBeenCalledWith('wink')
      expect(attr(button, 'data-mascot-reaction')).toBe('wink')
    })
  })

  describe('Controlled activity states & reaction restoration', () => {
    it('transitions across idle, thinking, talking, listening, sleeping, and back to idle', () => {
      const { rerender } = render(
        <Mascot {...BASE_PROPS} activity="idle" idleConfig={{ enabled: false }} />,
      )
      const button = screen.getByRole('button')
      expect(attr(button, 'data-mascot-activity')).toBe('idle')

      const states: MascotActivity[] = ['thinking', 'talking', 'listening', 'sleeping', 'idle']
      for (const state of states) {
        rerender(<Mascot {...BASE_PROPS} activity={state} idleConfig={{ enabled: false }} />)
        expect(attr(button, 'data-mascot-activity')).toBe(state)
      }
    })

    it('overlays reaction during thinking and talking, and restores activity afterwards', () => {
      const { rerender } = render(
        <Mascot {...BASE_PROPS} activity="thinking" idleConfig={{ enabled: false }} />,
      )
      const button = screen.getByRole('button')

      expect(attr(button, 'data-mascot-activity')).toBe('thinking')
      fireEvent.click(button)
      expect(attr(button, 'data-mascot-reaction')).toBe('blink')
      expect(attr(button, 'data-mascot-activity')).toBe('thinking')

      act(() => {
        vi.advanceTimersByTime(560)
      })
      expect(attr(button, 'data-mascot-reaction')).toBe('')
      expect(attr(button, 'data-mascot-activity')).toBe('thinking')

      rerender(<Mascot {...BASE_PROPS} activity="talking" idleConfig={{ enabled: false }} />)
      fireEvent.click(button)
      expect(attr(button, 'data-mascot-reaction')).toBe('blink')
      act(() => {
        vi.advanceTimersByTime(560)
      })
      expect(attr(button, 'data-mascot-reaction')).toBe('')
      expect(attr(button, 'data-mascot-activity')).toBe('talking')
    })

    it('restores updated activity if activity changes while reaction is playing', () => {
      const { rerender } = render(
        <Mascot {...BASE_PROPS} activity="talking" idleConfig={{ enabled: false }} />,
      )
      const button = screen.getByRole('button')

      fireEvent.click(button)
      expect(attr(button, 'data-mascot-reaction')).toBe('blink')

      rerender(<Mascot {...BASE_PROPS} activity="listening" idleConfig={{ enabled: false }} />)
      act(() => {
        vi.advanceTimersByTime(560)
      })

      expect(attr(button, 'data-mascot-reaction')).toBe('')
      expect(attr(button, 'data-mascot-activity')).toBe('listening')
    })
  })

  describe('Talking animation & audio synchronization seam', () => {
    it('sequences mouth frames at configurable fps and cancels cleanly on activity change', () => {
      const { rerender } = render(
        <Mascot
          {...BASE_PROPS}
          activity="talking"
          talkingConfig={{ fps: 10 }}
          idleConfig={{ enabled: false }}
        />,
      )
      const button = screen.getByRole('button')

      expect(attr(button, 'data-mascot-frame')).toBe('mouth-closed')
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-open')
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-wide')
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-open')
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-closed')

      rerender(
        <Mascot
          {...BASE_PROPS}
          activity="idle"
          talkingConfig={{ fps: 10 }}
          idleConfig={{ enabled: false }}
        />,
      )
      expect(attr(button, 'data-mascot-activity')).toBe('idle')
      expect(attr(button, 'data-mascot-frame')).toBe('neutral')
    })

    it('avoids duplicate animation loops when switching activities rapidly', () => {
      const setTimeoutSpy = vi.spyOn(window, 'setTimeout')
      const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout')

      const { rerender } = render(
        <Mascot {...BASE_PROPS} activity="talking" talkingConfig={{ fps: 10 }} />,
      )
      rerender(<Mascot {...BASE_PROPS} activity="thinking" talkingConfig={{ fps: 10 }} />)
      rerender(<Mascot {...BASE_PROPS} activity="talking" talkingConfig={{ fps: 10 }} />)

      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(2)
      const callsBefore = setTimeoutSpy.mock.calls.length
      act(() => {
        vi.advanceTimersByTime(100)
      })
      // Single sequence loop schedules exactly one next timer per tick
      expect(setTimeoutSpy.mock.calls.length - callsBefore).toBe(1)
    })

    it('renders dedicated talking sprite sheet frames when activitySprites.talking is provided', () => {
      render(
        <Mascot
          {...BASE_PROPS}
          activity="talking"
          talkingConfig={{ fps: 5 }}
          activitySprites={{
            talking: {
              src: '/mascots/fox-talk.webp',
              grid: [3, 1],
              frames: {
                'mouth-closed': 0,
                'mouth-open': 1,
                'mouth-wide': 2,
              },
            },
          }}
        />,
      )
      const button = screen.getByRole('button')
      const baseLayer = button.querySelectorAll('span > span > span')[0] as HTMLElement

      expect(baseLayer.style.backgroundImage).toContain('/mascots/fox-talk.webp')
      expect(baseLayer.style.backgroundPosition).toBe('0% 0%')

      act(() => {
        vi.advanceTimersByTime(200)
      })
      expect(baseLayer.style.backgroundPosition).toBe('50% 0%')

      act(() => {
        vi.advanceTimersByTime(200)
      })
      expect(baseLayer.style.backgroundPosition).toBe('100% 0%')
    })

    it('supports external audio amplitude props and pull getter without microphone deps', () => {
      const { rerender } = render(
        <Mascot
          {...BASE_PROPS}
          activity="talking"
          talkingConfig={{ audio: { enabled: true, amplitude: 0.05 } }}
        />,
      )
      const button = screen.getByRole('button')
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-closed')

      rerender(
        <Mascot
          {...BASE_PROPS}
          activity="talking"
          talkingConfig={{ audio: { enabled: true, amplitude: 0.35 } }}
        />,
      )
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-open')

      rerender(
        <Mascot
          {...BASE_PROPS}
          activity="talking"
          talkingConfig={{ audio: { enabled: true, amplitude: 0.85 } }}
        />,
      )
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-wide')

      let amp = 0.7
      rerender(
        <Mascot
          {...BASE_PROPS}
          activity="talking"
          talkingConfig={{ fps: 10, audio: { enabled: true, getAmplitude: () => amp } }}
        />,
      )
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-wide')
      amp = 0.0
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-closed')
    })
  })

  describe('Autonomous idle scheduler', () => {
    it('executes blink, look-around, yawn, stretch, and sleep thresholds', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0)
      const onActivityChange = vi.fn()

      render(
        <Mascot
          {...BASE_PROPS}
          onActivityChange={onActivityChange}
          idleConfig={{
            enabled: true,
            blinkInterval: [2, 2],
            lookAroundInterval: [5, 5],
            yawnAfter: 8,
            stretchAfter: 12,
            sleepAfter: 16,
          }}
        />,
      )
      const button = screen.getByRole('button')
      expect(attr(button, 'data-mascot-frame')).toBe('neutral')

      // t = 2s -> blink (160ms hold)
      act(() => {
        vi.advanceTimersByTime(2000)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('blink')
      act(() => {
        vi.advanceTimersByTime(160)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('neutral')

      // t = 5s -> look-around (1000ms hold)
      act(() => {
        vi.advanceTimersByTime(2840)
      })
      expect(attr(button, 'data-mascot-frame')).toMatch(/^look-/)
      act(() => {
        vi.advanceTimersByTime(1000)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('neutral')

      // t = 8s -> yawn (1100ms hold)
      act(() => {
        vi.advanceTimersByTime(2000)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('yawn')
      act(() => {
        vi.advanceTimersByTime(1100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('neutral')

      // t = 12s -> stretch (900ms hold; fires on next 16ms tick after look completes at 12s)
      act(() => {
        vi.advanceTimersByTime(2920)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('stretch')

      // t = 16s -> sleep
      act(() => {
        vi.advanceTimersByTime(3980)
      })
      expect(attr(button, 'data-mascot-activity')).toBe('sleeping')
      expect(onActivityChange).toHaveBeenCalledWith('sleeping')

      // Interaction wakes mascot back to idle
      fireEvent.click(button)
      expect(attr(button, 'data-mascot-activity')).toBe('idle')
      expect(onActivityChange).toHaveBeenCalledWith('idle')
    })

    it('avoids immediately repeating the same look-around direction', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0)
      render(
        <Mascot
          {...BASE_PROPS}
          idleConfig={{
            enabled: true,
            blinkInterval: [0, 0],
            lookAroundInterval: [2, 2],
            yawnAfter: 0,
            stretchAfter: 0,
            sleepAfter: 0,
          }}
        />,
      )
      const button = screen.getByRole('button')

      act(() => {
        vi.advanceTimersByTime(2000)
      })
      const firstLook = attr(button, 'data-mascot-frame')
      expect(firstLook).toMatch(/^look-/)

      act(() => {
        vi.advanceTimersByTime(1000) // finish hold
      })
      act(() => {
        vi.advanceTimersByTime(2000) // next look
      })
      const secondLook = attr(button, 'data-mascot-frame')
      expect(secondLook).toMatch(/^look-/)
      expect(secondLook).not.toBe(firstLook)
    })

    it('does not reset inactivity timer on React re-renders with inline config objects', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0)
      const onActivityChange = vi.fn()

      const { rerender } = render(
        <Mascot
          {...BASE_PROPS}
          onActivityChange={onActivityChange}
          idleConfig={{
            enabled: true,
            blinkInterval: [50, 50],
            lookAroundInterval: [50, 50],
            yawnAfter: 0,
            stretchAfter: 0,
            sleepAfter: 10,
          }}
        />,
      )

      act(() => {
        vi.advanceTimersByTime(6000)
      })

      // Re-render with fresh inline object literal should not reset the 10s sleep timer
      rerender(
        <Mascot
          {...BASE_PROPS}
          onActivityChange={onActivityChange}
          idleConfig={{
            enabled: true,
            blinkInterval: [50, 50],
            lookAroundInterval: [50, 50],
            yawnAfter: 0,
            stretchAfter: 0,
            sleepAfter: 10,
          }}
        />,
      )

      act(() => {
        vi.advanceTimersByTime(4000)
      })
      expect(attr(screen.getByRole('button'), 'data-mascot-activity')).toBe('sleeping')
    })

    it('resets inactivity timer on meaningful interaction', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0)
      render(
        <Mascot
          {...BASE_PROPS}
          idleConfig={{
            enabled: true,
            blinkInterval: [0, 0],
            lookAroundInterval: [0, 0],
            yawnAfter: 0,
            stretchAfter: 0,
            sleepAfter: 10,
          }}
        />,
      )
      const button = screen.getByRole('button')

      act(() => {
        vi.advanceTimersByTime(7000)
      })
      expect(attr(button, 'data-mascot-activity')).toBe('idle')

      // Click resets inactivity back to 0 -> needs another full 10s to sleep
      fireEvent.click(button)
      act(() => {
        vi.advanceTimersByTime(6000)
      })
      expect(attr(button, 'data-mascot-activity')).toBe('idle')

      act(() => {
        vi.advanceTimersByTime(4000)
      })
      expect(attr(button, 'data-mascot-activity')).toBe('sleeping')
    })

    it('never overrides explicit controlled activities (thinking/talking)', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0)
      render(
        <Mascot
          {...BASE_PROPS}
          activity="thinking"
          idleConfig={{
            enabled: true,
            blinkInterval: [1, 1],
            sleepAfter: 2,
          }}
        />,
      )
      const button = screen.getByRole('button')
      act(() => {
        vi.advanceTimersByTime(5000)
      })
      expect(attr(button, 'data-mascot-activity')).toBe('thinking')
      expect(attr(button, 'data-mascot-frame')).toMatch(/^thinking-/)
    })

    it('pauses scheduling when tab is hidden and resumes safely when visible', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0)
      render(
        <Mascot
          {...BASE_PROPS}
          idleConfig={{
            enabled: true,
            blinkInterval: [2, 2],
            lookAroundInterval: [0, 0],
            yawnAfter: 0,
            stretchAfter: 0,
            sleepAfter: 0,
          }}
        />,
      )
      const button = screen.getByRole('button')

      act(() => {
        setDocumentHidden(true)
      })
      act(() => {
        vi.advanceTimersByTime(10000)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('neutral')

      act(() => {
        setDocumentHidden(false)
      })
      act(() => {
        vi.advanceTimersByTime(2000)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('blink')
    })

    it('respects prefers-reduced-motion and cleans up timers on unmount and StrictMode', () => {
      mockMatchMedia({ reducedMotion: true })
      const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout')

      const { unmount } = render(
        <StrictMode>
          <Mascot
            {...BASE_PROPS}
            activity="talking"
            talkingConfig={{ fps: 10 }}
            idleConfig={{ enabled: true, blinkInterval: [1, 1] }}
          />
        </StrictMode>,
      )

      const button = screen.getByRole('button')
      act(() => {
        vi.advanceTimersByTime(2000)
      })
      // Reduced motion suppresses frame advancement
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-closed')

      unmount()
      expect(clearTimeoutSpy).toHaveBeenCalled()
    })
  })

  describe('Shipped fox activity atlas mapping', () => {
    it('maps all 9 frames of fox-activities.webp across talking, thinking, listening, and sleeping without fallback indicators', () => {
      const foxActivitySprites = {
        talking: {
          src: '/mascots/fox-activities.webp',
          grid: [3, 3] as const,
          frames: { 'mouth-closed': 0, 'mouth-open': 1, 'mouth-wide': 2 },
        },
        thinking: {
          src: '/mascots/fox-activities.webp',
          grid: [3, 3] as const,
          frames: { 'thinking-1': 3, 'thinking-2': 4 },
        },
        listening: {
          src: '/mascots/fox-activities.webp',
          grid: [3, 3] as const,
          frames: { 'listening-1': 5, 'listening-2': 6 },
        },
        sleeping: {
          src: '/mascots/fox-activities.webp',
          grid: [3, 3] as const,
          frames: { 'sleeping-1': 7, 'sleeping-2': 8 },
        },
      }

      const { rerender } = render(
        <Mascot
          {...BASE_PROPS}
          activity="talking"
          talkingConfig={{ fps: 10 }}
          activitySprites={foxActivitySprites}
        />,
      )
      const button = screen.getByRole('button')
      const baseLayer = button.querySelectorAll('span > span > span')[0] as HTMLElement

      expect(baseLayer.style.backgroundImage).toContain('/mascots/fox-activities.webp')
      expect(baseLayer.style.backgroundPosition).toBe('0% 0%')
      expect(button.querySelector('[data-mascot-indicator]')).toBeNull()

      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-open')
      expect(baseLayer.style.backgroundPosition).toBe('50% 0%')

      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(attr(button, 'data-mascot-frame')).toBe('mouth-wide')
      expect(baseLayer.style.backgroundPosition).toBe('100% 0%')

      rerender(
        <Mascot {...BASE_PROPS} activity="thinking" activitySprites={foxActivitySprites} />,
      )
      expect(attr(button, 'data-mascot-frame')).toBe('thinking-1')
      expect(baseLayer.style.backgroundPosition).toBe('0% 50%')
      expect(button.querySelector('[data-mascot-indicator="thinking"]')).toBeNull()

      rerender(
        <Mascot {...BASE_PROPS} activity="listening" activitySprites={foxActivitySprites} />,
      )
      expect(attr(button, 'data-mascot-frame')).toBe('listening-1')
      expect(baseLayer.style.backgroundPosition).toBe('100% 50%')
      expect(button.querySelector('[data-mascot-indicator="listening"]')).toBeNull()

      rerender(
        <Mascot {...BASE_PROPS} activity="sleeping" activitySprites={foxActivitySprites} />,
      )
      expect(attr(button, 'data-mascot-frame')).toBe('sleeping-1')
      expect(baseLayer.style.backgroundPosition).toBe('50% 100%')
      expect(button.querySelector('[data-mascot-indicator="sleeping"]')).toBeNull()
    })
  })
})
