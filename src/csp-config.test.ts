// @vitest-environment node
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The CSP in vercel.json allows the inline theme script in index.html by hash.
// Editing that script changes the hash; this fails until vercel.json is updated.
describe('vercel.json CSP', () => {
  it('allows every inline script in index.html by its sha256 hash', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8').replace(/\r\n/g, '\n')
    const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      headers: { headers: { key: string; value: string }[] }[]
    }
    const csp = vercel.headers
      .flatMap((h) => h.headers)
      .find((h) => h.key.startsWith('Content-Security-Policy'))?.value
    expect(csp).toBeTruthy()

    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!)
    expect(inline.length).toBeGreaterThan(0)
    for (const body of inline) {
      const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`
      expect(csp).toContain(hash)
    }
  })
})
