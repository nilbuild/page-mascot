'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Mascot,
  type MascotActivity,
  type MascotActivitySprites,
  type Reaction,
} from 'page-mascot'

const FOX_ACTIVITY_SPRITES: MascotActivitySprites = {
  talking: {
    src: '/mascots/fox-activities.webp',
    grid: [3, 3],
    frames: {
      'mouth-closed': 0,
      'mouth-open': 1,
      'mouth-wide': 2,
    },
  },
  thinking: {
    src: '/mascots/fox-activities.webp',
    grid: [3, 3],
    frames: {
      'thinking-1': 3,
      'thinking-2': 4,
    },
  },
  listening: {
    src: '/mascots/fox-activities.webp',
    grid: [3, 3],
    frames: {
      'listening-1': 5,
      'listening-2': 6,
    },
  },
  sleeping: {
    src: '/mascots/fox-activities.webp',
    grid: [3, 3],
    frames: {
      'sleeping-1': 7,
      'sleeping-2': 8,
    },
  },
}

/**
 * Provider-independent Next.js App Router client component example showing how
 * an AI portfolio assistant drives `Mascot` across streaming text and voice flows:
 *
 * 1. Initial load: `idle`
 * 2. Visitor sends message: `thinking`
 * 3. First streamed token arrives: `talking`
 * 4. Stream completes: `idle`
 * 5. Voice input starts: `listening` -> finishes -> `thinking` -> TTS plays -> `talking` -> `idle`
 *
 * No LLM SDK, OpenAI, NVIDIA, or Vercel AI dependency is required inside `page-mascot`.
 */
export function MascotAssistant() {
  const [activity, setActivity] = useState<MascotActivity>('idle')
  const [manualOverride, setManualOverride] = useState<MascotActivity | null>(null)
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([])
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [lastReaction, setLastReaction] = useState<Reaction | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      abortRef.current?.abort()
    }
  }, [])

  const cancelActiveRun = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    if (mountedRef.current) {
      setActivity('idle')
    }
  }, [])

  const sendPrompt = useCallback(async (promptText: string) => {
    const trimmed = promptText.trim()
    if (!trimmed) return

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setError(null)
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }, { role: 'assistant', text: '' }])
    setActivity('thinking')

    try {
      // Replace `/api/chat` with any streaming endpoint (Edge Route, SSE, fetch ReadableStream).
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        throw new Error(`Request failed (${response.status})`)
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let receivedFirstToken = false

      while (true) {
        const { value, done } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        if (!receivedFirstToken && chunk.length > 0) {
          receivedFirstToken = true
          if (mountedRef.current) setActivity('talking')
        }

        if (mountedRef.current && chunk) {
          setMessages((prev) => {
            const next = [...prev]
            const last = next[next.length - 1]
            if (last?.role === 'assistant') {
              next[next.length - 1] = { role: 'assistant', text: last.text + chunk }
            }
            return next
          })
        }
      }

      if (mountedRef.current) {
        setActivity('idle')
      }
    } catch (err) {
      if (!mountedRef.current) return
      if (err instanceof DOMException && err.name === 'AbortError') {
        setActivity('idle')
        return
      }
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setActivity('idle')
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
      }
    }
  }, [])

  const simulateVoiceTurn = useCallback(async () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setError(null)

    const wait = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(resolve, ms)
        controller.signal.addEventListener(
          'abort',
          () => {
            window.clearTimeout(timer)
            reject(new DOMException('Aborted', 'AbortError'))
          },
          { once: true },
        )
      })

    try {
      setActivity('listening')
      await wait(1500)
      if (!mountedRef.current) return

      setActivity('thinking')
      await wait(900)
      if (!mountedRef.current) return

      setActivity('talking')
      await wait(1800)
      if (!mountedRef.current) return

      setActivity('idle')
    } catch (err) {
      if (mountedRef.current && !(err instanceof DOMException && err.name === 'AbortError')) {
        setError('Voice session interrupted')
      }
      if (mountedRef.current) setActivity('idle')
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
      }
    }
  }, [])

  const effectiveActivity = manualOverride ?? activity

  return (
    <section className="flex flex-col gap-4 rounded-2xl border p-6">
      <div className="flex items-center gap-4">
        <Mascot
          directions="/mascots/fox-directions.webp"
          reactions="/mascots/fox-reactions.webp"
          activitySprites={FOX_ACTIVITY_SPRITES}
          size={140}
          mode="cycle"
          activity={effectiveActivity}
          talkingConfig={{ fps: 8 }}
          idleConfig={{
            enabled: true,
            blinkInterval: [3, 7],
            lookAroundInterval: [10, 25],
            yawnAfter: 30,
            stretchAfter: 45,
            sleepAfter: 120,
          }}
          onReact={(reaction) => setLastReaction(reaction)}
          onActivityChange={(next) => {
            if (!manualOverride) setActivity(next)
          }}
        />

        <div className="flex flex-col gap-1 text-sm">
          <div>
            Activity: <strong>{effectiveActivity}</strong>
          </div>
          {lastReaction && <div>Last reaction: {lastReaction}</div>}
          {error && <div role="alert">{error}</div>}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          const next = input
          setInput('')
          void sendPrompt(next)
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about my projects..."
          className="flex-1 rounded-lg border px-3 py-2"
        />
        <button type="submit" className="rounded-lg border px-3 py-2">
          Send
        </button>
        <button type="button" onClick={() => void simulateVoiceTurn()} className="rounded-lg border px-3 py-2">
          Voice
        </button>
        <button type="button" onClick={cancelActiveRun} className="rounded-lg border px-3 py-2">
          Stop
        </button>
      </form>

      <div className="flex flex-wrap gap-2 text-xs">
        {(['idle', 'thinking', 'talking', 'listening', 'sleeping'] as const).map((state) => (
          <button
            key={state}
            type="button"
            onClick={() => setManualOverride(manualOverride === state ? null : state)}
            className="rounded border px-2 py-1"
          >
            {manualOverride === state ? `Unlock (${state})` : `Force ${state}`}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 text-sm">
        {messages.map((m, idx) => (
          <div key={idx}>
            <strong>{m.role}:</strong> {m.text}
          </div>
        ))}
      </div>
    </section>
  )
}
