// @vitest-environment node
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Mascot } from '../src/index.js'

describe('Mascot SSR compatibility', () => {
  it('renders cleanly in Node without window or document', () => {
    const html = renderToString(
      <Mascot
        directions="/mascots/fox-directions.webp"
        reactions="/mascots/fox-reactions.webp"
        activity="thinking"
        idleConfig={{ enabled: true }}
      />,
    )
    expect(html).toContain('aria-label="Boop the mascot"')
    expect(html).toContain('data-mascot-activity="thinking"')
  })
})
