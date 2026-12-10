import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The production CSP in vercel.json pins the hash of every inline script in
// index.html. Editing the theme bootstrap script without updating the hash
// silently blocks it in production (the browser falls back to the light theme
// and logs a CSP violation), so this test makes the coupling visible in CI.

// Unit tests always run from the repo root (`npm test`).
const root = process.cwd()

function read(relativePath: string): string {
  return readFileSync(join(root, relativePath), 'utf8')
}

function contentSecurityPolicy(): string {
  const config = JSON.parse(read('vercel.json')) as {
    headers?: Array<{ headers?: Array<{ key: string; value: string }> }>
  }
  for (const entry of config.headers ?? []) {
    for (const header of entry.headers ?? []) {
      if (header.key.toLowerCase() === 'content-security-policy') return header.value
    }
  }
  throw new Error('vercel.json has no Content-Security-Policy header')
}

function inlineScripts(html: string): string[] {
  const scripts: string[] = []
  const pattern = /<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(html))) {
    scripts.push(match[1]!)
  }
  return scripts
}

function hash(script: string): string {
  const normalized = script.replaceAll('\r\n', '\n')
  return createHash('sha256').update(normalized).digest('base64')
}

describe('Content Security Policy', () => {
  it('hashes every inline script in index.html', () => {
    const csp = contentSecurityPolicy()
    const scripts = inlineScripts(read('index.html'))

    expect(scripts.length).toBeGreaterThan(0)
    for (const script of scripts) {
      expect(csp).toContain(`'sha256-${hash(script)}'`)
    }
  })
})
