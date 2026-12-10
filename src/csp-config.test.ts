// @vitest-environment node
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
  headers: { headers: { key: string; value: string }[] }[]
}
const headers = vercel.headers.flatMap((h) => h.headers)
const csp = headers.find((h) => h.key === 'Content-Security-Policy')?.value ?? ''

function directive(name: string): string[] {
  const entry = csp
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .find(([key]) => key === name)
  return entry ? entry.slice(1) : []
}

describe('vercel.json CSP', () => {
  it('enforces the policy instead of only reporting it', () => {
    expect(csp).toBeTruthy()
    expect(headers.some((h) => h.key === 'Content-Security-Policy-Report-Only')).toBe(false)
  })

  // Editing the inline theme script changes its hash; this fails until vercel.json is updated.
  it('allows every inline script in index.html by its sha256 hash', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8').replace(/\r\n/g, '\n')
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!)
    expect(inline.length).toBeGreaterThan(0)
    for (const body of inline) {
      const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`
      expect(directive('script-src')).toContain(hash)
    }
  })

  it('allows every origin the app talks to', () => {
    expect(directive('connect-src')).toEqual(
      expect.arrayContaining([
        "'self'",
        'https://*.supabase.co',
        'wss://*.supabase.co',
        'https://*.livekit.cloud',
        'wss://*.livekit.cloud',
        'https://*.livekit.run',
        'wss://*.livekit.run',
        'https://api.klipy.com',
        'https://api.bigdatacloud.net',
        'https://*.ingest.sentry.io',
        'https://*.ingest.de.sentry.io',
      ]),
    )
    expect(directive('script-src')).toContain('https://challenges.cloudflare.com')
    expect(directive('frame-src')).toContain('https://challenges.cloudflare.com')
    expect(directive('img-src')).toEqual(expect.arrayContaining(['data:', 'blob:', 'https:']))
    expect(directive('media-src')).toEqual(expect.arrayContaining(['blob:', 'https://*.supabase.co']))
    expect(directive('font-src')).toContain("'self'")
  })

  it('keeps the script policy free of unsafe sources', () => {
    for (const source of ["'unsafe-inline'", "'unsafe-eval'", '*', 'data:', 'blob:', 'https:']) {
      expect(directive('script-src')).not.toContain(source)
    }
    expect(directive('object-src')).toEqual(["'none'"])
    expect(directive('frame-ancestors')).toEqual(["'none'"])
  })
})
