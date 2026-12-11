import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const from = (f) => join(root, 'src', 'lib', f)
const to = (f) => join(root, 'mobile', 'src', 'lib', f)

// --check compares instead of writing (for CI): exits non-zero when any
// generated copy is stale. Comparisons normalize CRLF so Windows checkouts
// don't false-positive.
const CHECK = process.argv.includes('--check')
const pending = []
const norm = (s) => String(s).replaceAll('\r\n', '\n')
function planCopy(src, dest) {
  pending.push({ src, dest, content: readFileSync(src, 'utf8'), verbatim: true })
}
function planWrite(dest, content) {
  pending.push({ src: null, dest, content, verbatim: false })
}
function short(path) {
  return relative(root, path)
}

planCopy(from('database.types.ts'), to('database.types.ts'))
for (const f of ['countries.ts', 'constants.ts', 'error.ts', 'auth-user-tracker.ts', 'utils.ts', 'query-retry.ts', 'timezones.ts', 'links.ts', 'room-timeline.ts', 'profile-missing.ts', 'audio-format.ts', 'audio-waveform.ts', 'mode-availability.ts', 'sentry-scrub.ts', 'image-metadata.ts']) {
  planCopy(from(f), to(f))
}
// NOTE: mobile/src/features/voice-notes.ts is a mobile-maintained fork: the
// send hook takes a file uri (Blob is unusable with Supabase Storage on React
// Native). See the pin check below.
for (const f of ['matching.ts', 'discovery.ts', 'introductions.ts', 'votes.ts', 'signals.ts', 'moderation.ts', 'mentions.ts', 'access.ts', 'appeals.ts', 'created-clusters.ts', 'meetups.ts']) {
  const src = readFileSync(join(root, 'src', 'features', f), 'utf8').replaceAll(
    "from '../app/auth-context'",
    "from '../auth-context'",
  )
  planWrite(join(root, 'mobile', 'src', 'features', f), src)
}

{
  const web = readFileSync(join(root, 'src', 'features', 'notifications.ts'), 'utf8')
    .replaceAll("from '../app/auth-context'", "from '../auth-context'")
    .replaceAll('timeFormatter.format(', 'formatRelative(')
    .replace(
      "const timeFormatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })",
      [
        'function getTimeFormatter(): Intl.RelativeTimeFormat | null {',
        '  try {',
        "    return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })",
        '  } catch {',
        '    return null',
        '  }',
        '}',
        'const timeFormatter = getTimeFormatter()',
        '',
        'function formatRelative(value: number, unit: Intl.RelativeTimeFormatUnit): string {',
        '  if (timeFormatter) return timeFormatter.format(value, unit)',
        '  const abs = Math.abs(value)',
        "  const label = unit === 'minute' ? 'min' : unit",
        "  return abs + ' ' + label + (abs === 1 ? '' : 's') + ' ago'",
        '}',
      ].join('\n'),
    )
  if (web.includes('timeFormatter.format(-') || web.includes('const timeFormatter = new Intl')) {
    throw new Error('notifications RelativeTimeFormat transform failed')
  }
  planWrite(join(root, 'mobile', 'src', 'features', 'notifications.ts'), web)
}

const rnUploads = [
  {
    file: 'cluster.ts',
    anchor: '/chat-images',
    replacement: [
      "import { extFor, maybeResize, storagePath, uploadImageBytes } from '../lib/upload-image'",
      '',
      '/** Upload an image to the cluster\'s chat-images bucket; returns the storage path. */',
      'export async function uploadChatImage(',
      '  clusterId: string,',
      '  uri: string,',
      '  mime: string,',
      '  width: number,',
      '  height: number,',
      '): Promise<string> {',
      '  const final = await maybeResize(uri, mime, width, height, 1600)',
      '  const path = storagePath(clusterId, extFor(final.mime))',
      "  await uploadImageBytes('chat-images', path, final.uri, final.mime)",
      '  return path',
      '}',
    ].join('\n'),
  },
  {
    file: 'posts.ts',
    anchor: '/posts-images',
    replacement: [
      "import { extFor, maybeResize, storagePath, uploadImageBytes } from '../lib/upload-image'",
      '',
      "/** Upload an image to the cluster's posts-images bucket; returns the storage path. */",
      'export async function uploadPostImage(',
      '  clusterId: string,',
      '  uri: string,',
      '  mime: string,',
      '  width: number,',
      '  height: number,',
      '): Promise<string> {',
      '  const final = await maybeResize(uri, mime, width, height, 1600)',
      '  const path = storagePath(clusterId, extFor(final.mime))',
      "  await uploadImageBytes('posts-images', path, final.uri, final.mime)",
      '  return path',
      '}',
    ].join('\n'),
  },
]
for (const { file, anchor, replacement } of rnUploads) {
  let web = readFileSync(join(root, 'src', 'features', file), 'utf8')
    .replaceAll("from '../app/auth-context'", "from '../auth-context'")
    .replace("import { prepareImage } from '../lib/image'", '')
    .replace(
      new RegExp('/\\*\\* Upload an image to the cluster[^]*?\\n\\}', ''),
      replacement,
    )
  if (!web.includes(anchor) || web.includes('prepareImage')) {
    throw new Error('upload transform failed for ' + file)
  }
  if (file === 'cluster.ts') {
    // React Native cannot upload Blob/File/FormData to Supabase Storage, so
    // the web Blob-based voice upload is swapped for the ArrayBuffer path.
    // Everything else in the voice block syncs verbatim.
    // Working copies may be CRLF: normalize for matching, restore after.
    const eol = web.includes('\r\n') ? '\r\n' : '\n'
    web = web.replaceAll('\r\n', '\n')
    const voiceUploadAnchor = [
      '/** Upload a recorded voice blob; returns the bare storage path. */',
      'export async function uploadVoiceNote(',
      '  clusterId: string,',
      '  blob: Blob,',
      '  mime: string,',
      '  ext: string,',
      '): Promise<string> {',
      '  const supabase = requireSupabase()',
      "  const safeExt = /^[a-z0-9]+$/.test(ext) ? ext : 'm4a'",
      '  const path = `${clusterId}/${crypto.randomUUID()}.${safeExt}`',
      "  const { error } = await supabase.storage.from('voice-notes').upload(path, blob, {",
      '    contentType: mime,',
      '    upsert: false,',
      '  })',
      '  if (error) throw error',
      '  return path',
      '}',
    ].join('\n')
    // RN-only imports live at the top of the file, not at the injection
    // site, keeping the header convention intact.
    const voiceHeaderImports = [
      "import { newStorageId, uploadAudioBytes } from '../lib/upload-audio'",
      "import { extForVoiceMime } from '../lib/audio-format'",
      '',
    ].join('\n')
    if (web.includes('../lib/upload-audio') || web.startsWith('import { newStorageId')) {
      throw new Error('voice import injection failed for cluster.ts: unexpected existing import')
    }
    web = voiceHeaderImports + web
    const voiceUploadReplacement = [
      '/** Upload a recorded voice file; returns the bare storage path. */',
      'export async function uploadVoiceNote(',
      '  clusterId: string,',
      '  uri: string,',
      '  mime: string,',
      '): Promise<string> {',
      '  const path = `${clusterId}/${newStorageId()}.${extForVoiceMime(mime)}`',
      "  await uploadAudioBytes('voice-notes', path, uri, mime)",
      '  return path',
      '}',
    ].join('\n')
    if (!web.includes(voiceUploadAnchor)) {
      throw new Error('voice upload transform failed for cluster.ts: uploadVoiceNote anchors changed')
    }
    web = web.replace(voiceUploadAnchor, voiceUploadReplacement)
    if (!web.includes("uploadAudioBytes('voice-notes'")) {
      throw new Error('voice upload injection failed for cluster.ts')
    }
    if (eol === '\r\n') web = web.replaceAll('\n', '\r\n')
  }
  planWrite(join(root, 'mobile', 'src', 'features', file), web)
}

// realtime.ts is PINNED (mobile divergence: ref-counted useClusterChannel for
// tab-kept-mounted screens). Reconcile by hand if the web copy changes.
{
  const pinned = readFileSync(join(root, 'mobile', 'src', 'features', 'realtime.ts'), 'utf8')
  if (!pinned.includes('clusterChannelEntries')) {
    throw new Error('realtime.ts pin lost: ref-count registry missing')
  }
}
// voice-notes.ts is a mobile-maintained fork: the send hook takes a file uri
// (Blob is unusable with Supabase Storage on React Native) while the web copy
// takes a Blob. Pure helpers are shared by convention; reconcile by hand if
// the web copy changes.
{
  const fork = readFileSync(join(root, 'mobile', 'src', 'features', 'voice-notes.ts'), 'utf8')
  if (!fork.includes('MOBILE_VOICE_NOTES_FORK')) {
    throw new Error('voice-notes.ts fork lost: RN upload path missing')
  }
}
{
  // Web prefers the smaller sm.webp thumb (<img> handles it). React Native's
  // built-in Image cannot decode animated WebP in a standalone Android
  // release build (Expo Go bundles the decoder, so dev looks fine while the
  // APK grid stays blank), so the mobile copy prefers sm.gif — the last
  // known-good APK behavior. Selection posts md.gif either way, which is why
  // sending still worked while previews were empty.
  const web = readFileSync(join(root, 'src', 'features', 'gifs.ts'), 'utf8')
    .replaceAll('import.meta.env.VITE_KLIPY_APP_KEY', 'process.env.EXPO_PUBLIC_KLIPY_APP_KEY')
    .replaceAll('import.meta.env.VITE_KLIPY_ENDPOINT', 'process.env.EXPO_PUBLIC_KLIPY_ENDPOINT')
    .replaceAll(
      'g.file?.sm?.webp?.url ?? g.file?.sm?.gif?.url ?? url',
      'g.file?.sm?.gif?.url ?? url',
    )
  if (web.includes('import.meta.env')) throw new Error('gifs transform failed')
  if (web.includes('sm?.webp?.url ??')) throw new Error('gifs webp->gif transform failed')
  planWrite(join(root, 'mobile', 'src', 'features', 'gifs.ts'), web)
}
// Web draws mode icons with Lucide; mobile uses Phosphor, so the import and
// each `icon:` reference are rewritten to the matching Phosphor glyph.
const MODE_ICONS = {
  Cake: 'CakeIcon',
  CalendarCheck: 'CalendarCheckIcon',
  CalendarDays: 'CalendarDotsIcon',
  MapPin: 'MapPinIcon',
  Shuffle: 'ShuffleIcon',
  Users: 'UsersIcon',
}
let modes = readFileSync(from('modes.ts'), 'utf8')
const modesImport = /^import \{([^}]*)\} from 'lucide-react'$/m.exec(modes)
if (!modesImport) throw new Error('modes transform failed: lucide import not found')
const modeIconNames = modesImport[1].split(',').map((s) => s.trim()).filter(Boolean)
for (const name of modeIconNames) {
  if (!MODE_ICONS[name]) throw new Error(`modes transform failed: no Phosphor icon for ${name}`)
}
modes = modes
  .replace(modesImport[0], `import { ${modeIconNames.map((n) => MODE_ICONS[n]).sort().join(', ')} } from 'phosphor-react-native'`)
  .replace("import type { LucideIcon } from 'lucide-react'", "import type { Icon as PhosphorIcon } from 'phosphor-react-native'")
  .replaceAll('LucideIcon', 'PhosphorIcon')
  .replace(/icon: (\w+) \}/g, (m, name) => (MODE_ICONS[name] ? `icon: ${MODE_ICONS[name]} }` : m))
if (modes.includes('lucide')) throw new Error('modes transform failed: lucide reference left')
planWrite(to('modes.ts'), modes)
let geo = readFileSync(from('geo.ts'), 'utf8')
  .replace(
    /\/\*\* Promise wrapper around the browser Geolocation API\. \*\/[\s\S]*?^\}/m,
    `export async function getCurrentPosition(): Promise<GeoPoint> {
  const Location = await import('expo-location')
  const { status } = await Location.requestForegroundPermissionsAsync()
  if (status !== 'granted') throw new Error('Location permission was denied.')
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
  return { lat: pos.coords.latitude, lng: pos.coords.longitude }
}`,
  )
  .replaceAll('import.meta.env.VITE_GEOCODING_ENDPOINT', 'process.env.EXPO_PUBLIC_GEOCODING_ENDPOINT')
  .replaceAll('VITE_GEOCODING_ENDPOINT', 'EXPO_PUBLIC_GEOCODING_ENDPOINT')
planWrite(to('geo.ts'), geo)

if (CHECK) {
  const stale = pending.filter(({ dest, content }) => {
    let current
    try {
      current = readFileSync(dest, 'utf8')
    } catch {
      return true
    }
    return norm(current) !== norm(content)
  })
  if (stale.length > 0) {
    console.error('mobile generated copies are stale. Run `cd mobile && npm run sync:db-types` and commit:')
    for (const { dest } of stale) console.error('  ' + short(dest))
    process.exit(1)
  }
  console.log('mobile generated copies are in sync')
} else {
  for (const { src, dest, content, verbatim } of pending) {
    if (verbatim && src) copyFileSync(src, dest)
    else writeFileSync(dest, content)
  }
  console.log('synced database.types.ts + pure lib helpers from web src/lib (modes/geo adapted for RN)')
}
