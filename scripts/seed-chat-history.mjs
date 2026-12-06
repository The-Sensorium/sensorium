// Long chat history for the demo login's Aurora cluster, so paging back with
// "Load earlier messages" and scrolling through many photos can be tested on
// a real device. Photos come in portrait, wide, square and 4:3 shapes, so
// their final size differs from the 4:3 placeholder a row shows first.
//
// Opt-in only (npm run seed:chat-history). Rerunning replaces its own rows
// with fresh timestamps. Never run it before E2E, which reads Aurora's chat.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), 'seed-assets')

const MESSAGE_COUNT = 400
const SPACING_MS = 12 * 60 * 1000
const IMAGE_EVERY = 6
const REPLY_EVERY = 11
const CHUNK = 50

const IMAGES = [
  ['chat', 'desk_tall.jpg'],
  ['chat', 'lisbon_wide.jpg'],
  ['posts', 'brunch.jpg'],
  ['chat', 'puppy_tall.jpg'],
  ['chat', 'pasta_square.jpg'],
  ['chat', 'hike_tall.jpg'],
  ['chat', 'algarve_wide.jpg'],
  ['posts', 'book.jpg'],
]

const OPENERS = [
  'Has anyone tried',
  'I keep thinking about',
  'Quick question about',
  'Honestly not sure about',
  'Big fan of',
  'Still laughing at',
  'Remind me later about',
  'Okay hear me out on',
]

const TOPICS = [
  'the new coffee place near the station',
  'that hiking trail with the waterfall',
  'the book club pick for this month',
  'learning to cook proper ramen',
  'weekend plans if the weather holds',
  'the playlist someone shared yesterday',
  'board game night at mine',
  'the museum exhibit that just opened',
  'running a 10k before summer',
  'the bakery that sells out by nine',
]

const TAILS = [
  '',
  ' Thoughts?',
  ' Asking for a friend.',
  ' I could go either way honestly.',
  ' We should all go together sometime, it would be a fun afternoon and nobody has to plan much.',
  ' Let me know.',
  ' Long story, tell you later.',
]

const CAPTIONS = ['Look at this', 'From this morning', null, 'View from here', null, 'Found this on my walk']

// Deterministic, so a rerun can find and replace exactly its own rows.
function historyText(i) {
  return `${OPENERS[i % OPENERS.length]} ${TOPICS[(i * 7) % TOPICS.length]}?${TAILS[(i * 3) % TAILS.length]} (#${i + 1})`
}

function captionFor(i) {
  return CAPTIONS[Math.floor(i / IMAGE_EVERY) % CAPTIONS.length]
}

async function check(promise) {
  const { data, error } = await promise
  if (error) throw error
  return data
}

function chunks(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

export async function seedChatHistory(admin, { clusterIdFor }) {
  const clusterId = await clusterIdFor('Aurora')
  const prefix = `${clusterId}/history-`

  const members = await check(
    admin.from('cluster_members').select('user_id').eq('cluster_id', clusterId).is('left_at', null),
  )
  if (members.length === 0) throw new Error('Aurora has no members')
  const authors = members.map((m) => m.user_id)

  // ---- clear the previous run ----
  await check(admin.from('messages').delete().eq('cluster_id', clusterId).like('image_url', `${prefix}%`))
  const texts = Array.from({ length: MESSAGE_COUNT }, (_, i) => historyText(i))
  for (const batch of chunks(texts, CHUNK)) {
    await check(admin.from('messages').delete().eq('cluster_id', clusterId).in('content', batch))
  }

  // ---- photos ----
  const imagePaths = []
  for (const [i, [folder, file]] of IMAGES.entries()) {
    const path = `${prefix}${i}.jpg`
    await check(
      admin.storage
        .from('chat-images')
        .upload(path, readFileSync(join(ASSETS, folder, file)), { contentType: 'image/jpeg', upsert: true }),
    )
    imagePaths.push(path)
  }

  // ---- messages, oldest first ----
  const start = Date.now() - MESSAGE_COUNT * SPACING_MS
  const ids = []
  const indexes = Array.from({ length: MESSAGE_COUNT }, (_, i) => i)
  for (const batch of chunks(indexes, CHUNK)) {
    const rows = batch.map((i) => {
      const isImage = i % IMAGE_EVERY === IMAGE_EVERY - 1
      // Only messages from earlier batches have ids yet.
      const replyTo = i % REPLY_EVERY === REPLY_EVERY - 1 && i >= CHUNK ? ids[i - (i % CHUNK) - 1 - (i % 5)] : null
      return {
        cluster_id: clusterId,
        author_id: authors[(i * 5 + Math.floor(i / 3)) % authors.length],
        content: isImage ? captionFor(i) : texts[i],
        image_url: isImage ? imagePaths[Math.floor(i / IMAGE_EVERY) % imagePaths.length] : null,
        reply_to_id: replyTo,
        created_at: new Date(start + i * SPACING_MS).toISOString(),
      }
    })
    const inserted = await check(admin.from('messages').insert(rows).select('id,created_at').order('created_at'))
    for (const row of inserted) ids.push(row.id)
  }

  // Everyone has read it all, so the room opens at the bottom with no
  // unread badge.
  const now = new Date().toISOString()
  await check(admin.from('cluster_members').update({ last_read_message_at: now }).eq('cluster_id', clusterId))

  // The push fan-out trigger queued one bundled push per device; drop it so
  // a phone on this stack is not buzzed for seeded history.
  await check(
    admin
      .from('push_outbox')
      .delete()
      .eq('type', 'message')
      .eq('status', 'queued')
      .eq('data->>clusterId', clusterId),
  )

  console.log(
    `Seeded ${MESSAGE_COUNT} chat messages (${Math.floor(MESSAGE_COUNT / IMAGE_EVERY)} photos) in Aurora`,
  )
}
