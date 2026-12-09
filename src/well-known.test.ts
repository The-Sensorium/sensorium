// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const read = (path: string) => JSON.parse(readFileSync(resolve(root, path), 'utf8')) as unknown

type AssetLink = { relation: string[]; target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] } }
type Aasa = { applinks: { details: { appIDs: string[]; components: { '/': string }[] }[] } }
type IntentFilter = { autoVerify?: boolean; data: { scheme: string; host: string; pathPrefix: string }[] }
type AppJson = {
  expo: {
    ios: { bundleIdentifier: string; associatedDomains: string[] }
    android: { package: string; intentFilters: IntentFilter[] }
  }
}

const app = read('mobile/app.json') as AppJson
const linkHosts = ['www.thesensorium.online', 'preview.thesensorium.online']

describe('verified app links', () => {
  it('publishes Android asset links with real signing fingerprints', () => {
    const [link] = read('public/.well-known/assetlinks.json') as AssetLink[]
    expect(link!.relation).toEqual(['delegate_permission/common.handle_all_urls'])
    expect(link!.target.namespace).toBe('android_app')
    expect(link!.target.package_name).toBe(app.expo.android.package)
    expect(link!.target.sha256_cert_fingerprints.length).toBeGreaterThan(0)
    for (const fp of link!.target.sha256_cert_fingerprints) {
      expect(fp).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
    }
  })

  it('never trusts the public React Native debug key', () => {
    const [link] = read('public/.well-known/assetlinks.json') as AssetLink[]
    expect(link!.target.sha256_cert_fingerprints).not.toContain(
      'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C',
    )
  })

  it('checks CI APKs against a key the asset links trust', () => {
    const workflow = readFileSync(resolve(root, '.github/workflows/android-apk-build.yml'), 'utf8')
    const expected = workflow.match(/EXPECTED_SHA256: ([0-9a-f]{64})/)?.[1]
    expect(expected).toBeDefined()
    const [link] = read('public/.well-known/assetlinks.json') as AssetLink[]
    const trusted = link!.target.sha256_cert_fingerprints.map((fp) => fp.replaceAll(':', '').toLowerCase())
    expect(trusted).toContain(expected)
  })

  it('publishes the Apple association for the confirm path only', () => {
    const aasa = read('public/.well-known/apple-app-site-association') as Aasa
    const [detail] = aasa.applinks.details
    expect(detail!.appIDs).toHaveLength(1)
    const [teamId, ...bundle] = detail!.appIDs[0]!.split('.')
    expect(teamId).toMatch(/^[A-Z0-9]{10}$/)
    expect(bundle.join('.')).toBe(app.expo.ios.bundleIdentifier)
    expect(detail!.components.map((c) => c['/'])).toEqual(['/auth/confirm'])
  })

  it('serves the association files as JSON', () => {
    const vercel = read('vercel.json') as { headers: { source: string; headers: { key: string; value: string }[] }[] }
    const rule = vercel.headers.find((h) => h.source === '/.well-known/(.*)')
    expect(rule?.headers).toContainEqual({ key: 'Content-Type', value: 'application/json' })
  })

  it('claims only the confirm path on the hosts that serve the files', () => {
    expect(app.expo.ios.associatedDomains).toEqual(linkHosts.map((h) => `applinks:${h}`))
    const verified = app.expo.android.intentFilters.filter((f) => f.autoVerify)
    expect(verified).toHaveLength(1)
    expect(verified[0]!.data).toEqual(linkHosts.map((host) => ({ scheme: 'https', host, pathPrefix: '/auth/confirm' })))
  })
})
