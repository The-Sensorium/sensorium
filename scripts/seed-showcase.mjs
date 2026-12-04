// Store-screenshot showcase content layered on top of the demo seed. Run it
// with `npm run seed:showcase` (seed-demo.mjs --showcase). It fills the two
// clusters the demo login sees (Aurora and Drift) with profile photos, bios,
// chat history, posts with photos, comments, likes, a Signal, a meetup vote,
// intro answers and notifications, all timed relative to "now" so the app
// reads like a lived-in community on the day the screenshots are taken.
//
// Kept out of the default `seed:demo` on purpose: E2E runs against that seed
// and asserts empty states (no notifications, no signals in Aurora).
//
// Rerunnable: every run removes the previous showcase rows (matched by the
// catalog below) and recreates them with fresh timestamps. `seed:demo` alone
// never removes them; `supabase db reset` then `seed:demo` returns to the
// plain demo data.
//
// Photos in scripts/seed-assets are from Unsplash (unsplash.com/license),
// listed in scripts/seed-assets/CREDITS.md.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), 'seed-assets')

const MIN = 60 * 1000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

function ago(ms) {
  return new Date(Date.now() - ms).toISOString()
}

function ahead(ms) {
  return new Date(Date.now() + ms).toISOString()
}

// Seed slots ('diya' / 'rio' / PEOPLE index) for everyone who appears below.
const P = {
  diya: 'diya',
  rio: 'rio',
  sofia: 0,
  javier: 1,
  amelia: 2,
  kenji: 3,
  freya: 4,
  noah: 5,
  camille: 6,
  arjun: 7,
  lucia: 8,
  mei: 9,
  iskander: 12,
  yuna: 17,
  carla: 21,
  miguel: 22,
  gaia: 27,
  priya: 31,
  diego: 32,
  liam: 34,
}

// Avatar file in seed-assets/avatars, plus showcase-only profile details.
const PROFILES = {
  diya: {
    pronouns: 'she/her',
    status: 'Planning a weekend hike',
    bio: 'Product designer in Lisbon. Collector of half-read books, strong coffee and long walks along the river.',
  },
  rio: {
    pronouns: 'he/him',
    status: 'Thinking out loud',
    bio: 'Sound engineer by day, amateur cook by night. Always looking for the next great playlist.',
  },
  sofia: {
    pronouns: 'she/her',
    status: 'Chasing golden hour',
    bio: 'Architect and sunset enthusiast. If there is a viewpoint in Lisbon, I have probably sketched it.',
  },
  javier: {
    pronouns: 'he/him',
    status: 'Rolling pasta dough',
    bio: 'Software engineer in Mexico City. Weekend cook, terrible guitarist, great listener.',
  },
  amelia: {
    pronouns: 'she/her',
    status: 'Brunch scouting',
    bio: 'Nurse in New York. I run on coffee, crosswords and good conversations.',
  },
  kenji: {
    pronouns: 'he/him',
    status: 'Settling into the new job',
    bio: 'Illustrator at a small studio in Tokyo. Ask me about film cameras.',
  },
  freya: {
    pronouns: 'she/her',
    status: 'Reading',
    bio: 'Teacher in Berlin. Running our unofficial book club, one chapter at a time.',
  },
  noah: {
    pronouns: 'he/him',
    status: 'Working from home',
    bio: 'Data analyst in Toronto. Hockey fan, dog sitter, maker of very serious spreadsheets.',
  },
  arjun: {
    pronouns: 'he/him',
    status: 'Working',
    bio: 'Startup founder in Bangalore. Trying to read one book a week and mostly succeeding.',
  },
  iskander: {
    pronouns: 'he/him',
    status: 'Out for a walk',
    bio: 'Civil engineer in Cairo. Long walks by the Nile, too much coffee.',
  },
  yuna: {
    pronouns: 'she/her',
    status: 'On the trail',
    bio: 'UX researcher in Seoul. Bouldering, hiking, then dumplings. In that order.',
  },
  miguel: {
    pronouns: 'he/him',
    status: 'Busy',
    bio: 'Physiotherapist in Porto. Surfing whenever the Atlantic allows it.',
  },
  gaia: {
    pronouns: 'she/her',
    status: 'Puppy training',
    bio: 'Chef in Bologna. Fresh pasta, long dinners, and now a very small dog.',
  },
  diego: {
    pronouns: 'he/him',
    status: 'Football on Sunday',
    bio: 'Physics teacher in Buenos Aires. Football on Sundays, no exceptions.',
  },
  carla: { pronouns: 'she/her', bio: 'Pharmacist in Lisbon. Weekend market regular.' },
  camille: { pronouns: 'she/her', bio: 'Florist in Lyon. Plants everywhere.' },
  lucia: { pronouns: 'she/her', bio: 'Dancer and choreographer in Sao Paulo.' },
  mei: { pronouns: 'she/her', bio: 'Travel writer based in Singapore.' },
  priya: { pronouns: 'she/her', bio: 'Medical student in Kochi.' },
  liam: { pronouns: 'he/him', bio: 'Barista and part-time musician in Dublin.' },
}

// Chat history. `at` is how long ago the message was sent.
const MESSAGES = {
  Aurora: [
    { key: 'k1', by: 'kenji', at: 26 * HOUR, text: 'Morning from Tokyo! Just finished my first week at the new studio 🎉' },
    { key: 'f1', by: 'freya', at: 26 * HOUR - 6 * MIN, text: 'Congrats Kenji!! How is the team?' },
    { key: 'k2', by: 'kenji', at: 26 * HOUR - 9 * MIN, text: 'Small, kind, and very into coffee. I fit right in.' },
    { key: 's1', by: 'sofia', at: 25 * HOUR, text: 'That is the dream. Mine is mostly sticky notes and deadlines this week 😅' },
    { key: 'a1', by: 'amelia', at: 3 * HOUR, text: 'Anyone up for a video call this weekend? Feels like ages since we all caught up' },
    { key: 'r1', by: 'rio', at: 3 * HOUR - 4 * MIN, text: 'I am in. Saturday works best for me' },
    { key: 'j1', by: 'javier', at: 3 * HOUR - 7 * MIN, text: 'Saturday evening Lisbon time is morning for me, perfect' },
    { key: 'd1', by: 'diya', at: 3 * HOUR - 12 * MIN, text: 'Count me in! I just set up a meetup so we can vote on a time 🗓️' },
    { key: 'n1', by: 'noah', at: 2 * HOUR + 40 * MIN, text: 'Can we start with a quick round of "best thing this week"? Loved that last time' },
    { key: 'f2', by: 'freya', at: 2 * HOUR + 35 * MIN, text: 'Yes please. Mine is finally finishing the book Diya recommended 📚' },
    { key: 'd2', by: 'diya', at: 2 * HOUR + 30 * MIN, text: 'Freya! Which ending do you think was the real one?', replyTo: 'f2' },
    { key: 'f3', by: 'freya', at: 2 * HOUR + 28 * MIN, text: 'Not saying a word until Saturday 🤐' },
    { key: 's2', by: 'sofia', at: 1 * HOUR + 10 * MIN, text: 'Weekend trip to the Algarve. Highly recommend going off season', image: 'algarve' },
    { key: 'r2', by: 'rio', at: 1 * HOUR + 5 * MIN, text: '@Diya Sharma this is where our birthday trip should happen next July' },
    { key: 'k3', by: 'kenji', at: 58 * MIN, text: 'Adding it to the birthday trip list 🌊' },
    { key: 'a2', by: 'amelia', at: 20 * MIN, text: 'Voted for Saturday. See you all there!' },
  ],
  Drift: [
    { key: 'am1', by: 'amelia', at: 9 * HOUR, text: 'Hi everyone! Excited to meet a totally random mix of people 👋' },
    { key: 'ar1', by: 'arjun', at: 8 * HOUR + 50 * MIN, text: 'Hello from Bangalore! What is everyone\'s go-to weekend thing?' },
    { key: 'is1', by: 'iskander', at: 8 * HOUR + 30 * MIN, text: 'Long walks by the Nile and too much coffee' },
    { key: 'yu1', by: 'yuna', at: 8 * HOUR + 10 * MIN, text: 'Bouldering, then dumplings. In that order 🥟' },
    { key: 'di1', by: 'diya', at: 7 * HOUR, text: 'Bookshops and long lunches in Lisbon. Hi all, so glad to be here!' },
    { key: 'ga1', by: 'gaia', at: 50 * MIN, text: 'Cooking for friends. Also I adopted a puppy yesterday, photos in Posts 🐶' },
    { key: 'de1', by: 'diego', at: 35 * MIN, text: 'Football on Sundays, no exceptions ⚽' },
    { key: 'mi1', by: 'miguel', at: 12 * MIN, text: 'Surfing when the Atlantic allows it. Gaia, that puppy is adorable' },
  ],
}

const REACTIONS = {
  Aurora: [
    { on: 'k1', emoji: '🎉', by: ['freya', 'sofia', 'diya', 'noah', 'rio'] },
    { on: 'k1', emoji: '❤️', by: ['amelia', 'javier'] },
    { on: 'd1', emoji: '👍', by: ['rio', 'amelia', 'noah', 'kenji'] },
    { on: 'n1', emoji: '😂', by: ['freya', 'diya'] },
    { on: 's2', emoji: '😍', by: ['diya', 'kenji', 'amelia', 'javier'] },
    { on: 'r2', emoji: '🙌', by: ['sofia', 'kenji', 'diya'] },
  ],
  Drift: [
    { on: 'am1', emoji: '👋', by: ['arjun', 'yuna', 'diya', 'gaia'] },
    { on: 'yu1', emoji: '😂', by: ['diego', 'amelia'] },
    { on: 'di1', emoji: '❤️', by: ['amelia', 'yuna', 'gaia'] },
  ],
}

// Messages the demo login has not read yet, per cluster (unread badge).
const UNREAD_FOR_DIYA = { Aurora: 2, Drift: 3 }

const POSTS = [
  {
    key: 'lisbon',
    cluster: 'Aurora',
    by: 'sofia',
    at: 6 * HOUR,
    title: 'Golden hour in Lisbon',
    content: 'Caught this from Miradouro da Graça on the way home. Tag yourself, I am the tiny tram.',
    image: 'lisbon',
    likes: ['diya', 'kenji', 'freya', 'amelia', 'rio', 'javier', 'noah'],
    comments: [
      { by: 'kenji', at: 5 * HOUR, text: 'This is unreal. Saving it as my wallpaper', likes: ['sofia', 'diya'] },
      { by: 'diya', at: 4 * HOUR + 30 * MIN, text: 'That light! We need a group walk up there next time everyone is in town', likes: ['sofia', 'rio', 'freya'] },
      { by: 'sofia', at: 4 * HOUR, text: 'Deal. I know the best pastel de nata spot on the way 😉', replyTo: 1 },
    ],
  },
  {
    key: 'desk',
    cluster: 'Aurora',
    by: 'kenji',
    at: 1 * DAY + 2 * HOUR,
    title: 'First week at the new studio',
    content: 'Small team, big plans, and a desk lamp that has already seen too many late nights. Thank you all for the encouragement this month. It meant a lot.',
    image: 'desk',
    likes: ['diya', 'sofia', 'freya', 'amelia', 'noah', 'rio'],
    comments: [
      { by: 'amelia', at: 1 * DAY, text: 'So proud of you! Show us your first illustration when you can', likes: ['kenji'] },
      { by: 'noah', at: 22 * HOUR, text: 'That setup is way too tidy for a first week 😄', likes: ['kenji', 'freya'] },
    ],
  },
  {
    key: 'books',
    cluster: 'Aurora',
    by: 'freya',
    at: 2 * DAY + 3 * HOUR,
    title: 'Book club pick for January?',
    content: 'Shortlist so far:\n1. Klara and the Sun\n2. The Midnight Library\n3. Project Hail Mary\n\nVote in the comments, or pitch a wildcard!',
    likes: ['diya', 'amelia', 'javier', 'kenji'],
    comments: [
      { by: 'diya', at: 2 * DAY, text: 'Project Hail Mary, no contest. You will laugh out loud', likes: ['freya', 'noah'] },
      { by: 'javier', at: 2 * DAY - 2 * HOUR, text: 'Klara and the Sun for me. Something quieter for the new year', likes: ['amelia'] },
      { by: 'noah', at: 1 * DAY + 20 * HOUR, text: 'Seconding Diya, I have heard great things', replyTo: 0 },
    ],
  },
  {
    key: 'pasta',
    cluster: 'Aurora',
    by: 'javier',
    at: 3 * DAY + 5 * HOUR,
    title: 'Sunday pasta project',
    content: 'Third attempt at hand rolled tagliatelle and it finally held together. Recipe in the comments if anyone wants it.',
    image: 'pasta',
    likes: ['sofia', 'rio', 'diya', 'amelia', 'freya'],
    comments: [
      { by: 'rio', at: 3 * DAY + 2 * HOUR, text: 'Yes please, recipe! Mine always turns into a sticky mess', likes: ['javier'] },
      { by: 'javier', at: 3 * DAY + 1 * HOUR, text: '100g flour per egg, rest it for 30 minutes, and be generous with the semolina on the board', replyTo: 0, likes: ['rio', 'diya'] },
    ],
  },
  {
    key: 'book',
    cluster: 'Aurora',
    by: 'diya',
    at: 4 * DAY + 2 * HOUR,
    title: 'Weekend reset',
    content: 'Rainy Sunday, oat latte, and finally starting the book Freya lent me. Highly recommend doing absolutely nothing for an afternoon.',
    image: 'book',
    likes: ['freya', 'sofia', 'kenji', 'amelia', 'rio', 'noah', 'javier'],
    comments: [
      { by: 'freya', at: 4 * DAY, text: 'You are going to love chapter 12. That is all I am saying', likes: ['diya'] },
      { by: 'kenji', at: 3 * HOUR, text: 'This is exactly the energy I need this weekend', likes: ['diya'] },
    ],
  },
  {
    key: 'puppy',
    cluster: 'Drift',
    by: 'gaia',
    at: 1 * HOUR,
    title: 'Say hi to Biscotto',
    content: 'New family member, 10 weeks old, and already running the house. Puppy tips very welcome!',
    image: 'puppy',
    likes: ['diya', 'amelia', 'yuna', 'miguel', 'diego', 'arjun'],
    comments: [
      { by: 'amelia', at: 45 * MIN, text: 'Biscotto!! The perfect name', likes: ['gaia', 'diya'] },
      { by: 'diya', at: 30 * MIN, text: 'Those ears 😍 Short training sessions and lots of naps, he will be a star', likes: ['gaia'] },
    ],
  },
  {
    key: 'hike',
    cluster: 'Drift',
    by: 'yuna',
    at: 5 * HOUR,
    title: 'Trail day',
    content: 'Bukhansan this morning. Legs are jelly, but the view was worth every single step.',
    image: 'hike',
    likes: ['diya', 'iskander', 'diego', 'gaia'],
    comments: [
      { by: 'iskander', at: 4 * HOUR, text: 'Stunning. How long is the trail?', likes: ['yuna'] },
      { by: 'yuna', at: 3 * HOUR + 40 * MIN, text: 'About four hours up and back, with plenty of snack breaks', replyTo: 0 },
    ],
  },
  {
    key: 'brunch',
    cluster: 'Drift',
    by: 'amelia',
    at: 2 * DAY,
    title: 'Brunch spot recommendations?',
    content: 'Found this little place near the river and now I want to try everyone\'s favourites. Drop yours below, any city counts!',
    image: 'brunch',
    likes: ['arjun', 'diya', 'miguel'],
    comments: [
      { by: 'miguel', at: 1 * DAY + 20 * HOUR, text: 'Any café by the Foz in Porto, and order the toasted bread with butter', likes: ['amelia'] },
      { by: 'arjun', at: 1 * DAY + 18 * HOUR, text: 'Masala dosa and filter coffee. Best brunch in the world, I will not be taking questions' },
    ],
  },
]

const SIGNALS = [
  {
    cluster: 'Aurora',
    by: 'noah',
    at: 5 * HOUR,
    prompt: 'Any tips for staying focused while working from home? My afternoons have been a write-off lately.',
    status: 'open',
    replies: [
      { by: 'freya', at: 4 * HOUR + 30 * MIN, text: 'Pomodoro saved me. 25 minutes on, 5 off, and a proper walk at lunch.' },
      { by: 'diya', at: 4 * HOUR, text: 'I block my afternoon in the calendar and work from a café twice a week. The change of scene helps a lot.' },
      { by: 'kenji', at: 3 * HOUR, text: 'Headphones on, phone in another room. Sounds simple, works every time.' },
    ],
  },
  {
    cluster: 'Aurora',
    by: 'amelia',
    at: 6 * DAY,
    prompt: 'Looking for a beginner friendly camera for travel. Any recommendations?',
    status: 'resolved',
    replies: [
      { by: 'kenji', at: 6 * DAY - 2 * HOUR, text: 'A used mirrorless with a small prime lens. Light, simple, great photos.' },
      { by: 'amelia', at: 5 * DAY, text: 'Ordered one! Thank you Kenji 📷' },
    ],
  },
]

const MEETUP = {
  cluster: 'Aurora',
  by: 'diya',
  label: 'Weekend catch-up call',
  createdAt: 3 * HOUR - 12 * MIN,
  closesIn: 2 * DAY,
  slots: [
    { inDays: 3, hourUtc: 18, votes: ['diya', 'rio', 'amelia', 'sofia', 'freya'] },
    { inDays: 4, hourUtc: 16, votes: ['javier', 'noah'] },
    { inDays: 4, hourUtc: 20, votes: ['kenji'] },
  ],
}

// Intro answers by question id (1: what do you do, 2: hobbies, 3: working
// toward, 4: misunderstood, 5: hoping to get from this cluster).
const INTROS = {
  diya: [
    'Product designer at a travel startup in Lisbon.',
    'Reading, long walks, and trying every bakery in the city.',
    'Leading my first big redesign, and running a half marathon in spring.',
    'I am quiet at first, but I promise I am having a great time.',
    'Friends around the world who share the same birthday. How cool is that?',
  ],
  rio: [
    'Sound engineer for live events and podcasts.',
    'Cooking, vinyl hunting, and five-a-side football.',
    'Building a small home studio.',
    'People think I am always serious. I just concentrate with my whole face.',
    'People to celebrate July 12th with every year.',
  ],
  sofia: [
    'Architect, mostly housing projects around Lisbon.',
    'Sketching viewpoints, photography, and swimming in the sea all year.',
    'Finishing my licensing exam.',
    'That I am a morning person. I am not. The sunsets are just better.',
    'A circle of friends who get it.',
  ],
  javier: [
    'Backend engineer at a fintech in Mexico City.',
    'Cooking Italian food badly, then less badly.',
    'Learning Portuguese before a trip to Lisbon.',
    'I am not shy, I am just thinking about pasta.',
    'Good conversations with people I would never have met otherwise.',
  ],
  amelia: [
    'ER nurse in New York.',
    'Crosswords, brunch, and long runs along the Hudson.',
    'A masters in public health.',
    'I can switch off from work. I really can. Mostly.',
    'Some calm, kind people to talk to after long shifts.',
  ],
  kenji: [
    'Illustrator at a small animation studio in Tokyo.',
    'Film photography and cycling around the city.',
    'My first picture book.',
    'People assume I am an introvert. I just like small groups.',
    'Feedback, friendship, and new perspectives.',
  ],
  freya: [
    'Primary school teacher in Berlin.',
    'Books, board games, and the occasional lake swim.',
    'Reading fifty books this year.',
    'I am competitive about board games. Very.',
    'A book club that actually finishes the books.',
  ],
  noah: [
    'Data analyst at a healthcare company in Toronto.',
    'Hockey, dog sitting, and cooking big Sunday dinners.',
    'Better habits while working from home.',
    'I love spreadsheets, but I am fun, I swear.',
    'Accountability buddies and good laughs.',
  ],
  arjun: [
    'Co-founder of a small edtech startup in Bangalore.',
    'Reading, chess, and cricket on weekends.',
    'Our first thousand students.',
    'I am not always working. Only most of the time.',
    'Perspectives from outside my bubble.',
  ],
  iskander: [
    'Civil engineer working on bridges in Cairo.',
    'Long walks, photography, and too much coffee.',
    'Getting my chartered engineer status.',
    'I look serious in photos but I laugh a lot.',
    'Friends from completely different walks of life.',
  ],
}

const NOTIFICATIONS = [
  { type: 'mention', cluster: 'Aurora', from: 'rio', at: 1 * HOUR + 5 * MIN, title: 'Rio Mendez mentioned you', payload: { message: 'r2' } },
  { type: 'post_comment', cluster: 'Aurora', from: 'kenji', at: 3 * HOUR, title: 'Kenji Sato replied to your post', body: 'This is exactly the energy I need this weekend', payload: { post: 'book' } },
  { type: 'post_like', cluster: 'Aurora', from: 'noah', at: 4 * HOUR, title: 'Noah Park liked your post', payload: { post: 'book' } },
  { type: 'signal_new', cluster: 'Aurora', from: 'noah', at: 5 * HOUR, title: 'Noah Park needs help', body: SIGNALS[0].prompt, payload: { signal: 0 } },
]

function readAsset(...parts) {
  return readFileSync(join(ASSETS, ...parts))
}

async function check(promise) {
  const { data, error } = await promise
  if (error) throw error
  return data
}

export async function seedShowcase(admin, { userIdFor, clusterIdFor }) {
  const ids = {}
  for (const [name, slot] of Object.entries(P)) {
    ids[name] = await userIdFor(slot)
  }
  const clusters = { Aurora: await clusterIdFor('Aurora'), Drift: await clusterIdFor('Drift') }
  const clusterIds = Object.values(clusters)

  // ---- profiles + avatars ----
  for (const [name, info] of Object.entries(PROFILES)) {
    const userId = ids[name]
    const fullPath = `${userId}/showcase_full.jpg`
    const thumbPath = `${userId}/showcase_thumb.jpg`
    for (const [path, file] of [
      [fullPath, `${name}_full.jpg`],
      [thumbPath, `${name}_thumb.jpg`],
    ]) {
      await check(
        admin.storage
          .from('avatars')
          .upload(path, readAsset('avatars', file), { contentType: 'image/jpeg', upsert: true }),
      )
    }
    await check(
      admin
        .from('profiles')
        .update({
          avatar_url: fullPath,
          avatar_thumb_url: thumbPath,
          bio: info.bio,
          pronouns: info.pronouns,
          ...(info.status ? { current_status: info.status } : {}),
        })
        .eq('id', userId),
    )
  }

  // ---- clear the previous showcase run ----
  const messageTexts = Object.values(MESSAGES).flat().map((m) => m.text)
  await check(
    admin.from('messages').delete().in('cluster_id', clusterIds).in('content', messageTexts),
  )
  await check(
    admin.from('posts').delete().in('cluster_id', clusterIds).in('title', POSTS.map((p) => p.title)),
  )
  await check(
    admin.from('signals').delete().in('cluster_id', clusterIds).in('prompt', SIGNALS.map((s) => s.prompt)),
  )
  await check(
    admin.from('meetups').delete().eq('cluster_id', clusters[MEETUP.cluster]).eq('week_label', MEETUP.label),
  )
  await check(
    admin.from('notifications').delete().in('user_id', Object.values(ids)).in('cluster_id', clusterIds),
  )

  // Drift is a brand new cluster in the base seed; give it a few days of
  // history so its older posts and chat read naturally.
  await check(admin.from('clusters').update({ created_at: ago(3 * DAY) }).eq('id', clusters.Drift))

  // ---- chat ----
  const messageIds = {}
  for (const [clusterName, messages] of Object.entries(MESSAGES)) {
    const clusterId = clusters[clusterName]
    for (const m of messages) {
      let imageUrl = null
      if (m.image) {
        imageUrl = `${clusterId}/showcase-${m.image}.jpg`
        await check(
          admin.storage
            .from('chat-images')
            .upload(imageUrl, readAsset('posts', `${m.image}.jpg`), { contentType: 'image/jpeg', upsert: true }),
        )
      }
      const row = await check(
        admin
          .from('messages')
          .insert({
            cluster_id: clusterId,
            author_id: ids[m.by],
            content: m.text,
            image_url: imageUrl,
            reply_to_id: m.replyTo ? messageIds[m.replyTo] : null,
            created_at: ago(m.at),
          })
          .select('id')
          .single(),
      )
      messageIds[m.key] = row.id
    }

    for (const r of REACTIONS[clusterName] ?? []) {
      await check(
        admin.from('message_reactions').insert(
          r.by.map((who) => ({
            cluster_id: clusterId,
            message_id: messageIds[r.on],
            user_id: ids[who],
            emoji: r.emoji,
          })),
        ),
      )
    }

    // Everyone has read the chat, except the demo login's last few messages.
    const unread = UNREAD_FOR_DIYA[clusterName] ?? 0
    const lastRead = messages[messages.length - 1 - unread]
    const members = await check(
      admin.from('cluster_members').select('user_id').eq('cluster_id', clusterId).is('left_at', null),
    )
    for (const { user_id } of members) {
      const at = user_id === ids.diya ? ago(lastRead.at) : new Date().toISOString()
      await check(
        admin
          .from('cluster_members')
          .update({ last_read_message_at: at })
          .eq('cluster_id', clusterId)
          .eq('user_id', user_id),
      )
    }
    const readRows = []
    for (const m of messages) {
      for (const { user_id } of members) {
        if (user_id === ids[m.by]) continue
        if (user_id === ids.diya && m.at < lastRead.at) continue
        readRows.push({ message_id: messageIds[m.key], user_id, read_at: ago(Math.max(m.at - 2 * MIN, 0)) })
      }
    }
    await check(admin.from('message_reads').upsert(readRows, { ignoreDuplicates: true }))
  }

  // Reactions above raise "reacted to your message" notifications through the
  // database trigger; keep only the newest few for the demo login so the
  // Notifications list stays varied.
  const reactionNotes = await check(
    admin
      .from('notifications')
      .select('id')
      .eq('user_id', ids.diya)
      .eq('type', 'reaction')
      .order('created_at', { ascending: false }),
  )
  if (reactionNotes.length > 2) {
    await check(
      admin.from('notifications').delete().in('id', reactionNotes.slice(2).map((n) => n.id)),
    )
  }
  for (const [i, n] of reactionNotes.slice(0, 2).entries()) {
    await check(
      admin
        .from('notifications')
        .update({ created_at: ago((40 + i * 50) * MIN), read_at: i === 0 ? null : ago(30 * MIN) })
        .eq('id', n.id),
    )
  }

  // ---- posts ----
  const postIds = {}
  for (const p of POSTS) {
    const clusterId = clusters[p.cluster]
    let imageUrl = null
    if (p.image) {
      imageUrl = `${clusterId}/showcase-${p.image}.jpg`
      await check(
        admin.storage
          .from('posts-images')
          .upload(imageUrl, readAsset('posts', `${p.image}.jpg`), { contentType: 'image/jpeg', upsert: true }),
      )
    }
    const post = await check(
      admin
        .from('posts')
        .insert({
          cluster_id: clusterId,
          author_id: ids[p.by],
          title: p.title,
          content: p.content,
          image_url: imageUrl,
          created_at: ago(p.at),
        })
        .select('id')
        .single(),
    )
    postIds[p.key] = post.id
    await check(
      admin.from('post_likes').insert(
        p.likes.map((who, i) => ({
          cluster_id: clusterId,
          post_id: post.id,
          user_id: ids[who],
          liked_at: ago(Math.max(p.at - (i + 1) * 7 * MIN, MIN)),
        })),
      ),
    )
    const commentIds = []
    for (const c of p.comments) {
      const comment = await check(
        admin
          .from('post_comments')
          .insert({
            cluster_id: clusterId,
            post_id: post.id,
            author_id: ids[c.by],
            content: c.text,
            parent_comment_id: c.replyTo != null ? commentIds[c.replyTo] : null,
            created_at: ago(c.at),
          })
          .select('id')
          .single(),
      )
      commentIds.push(comment.id)
      if (c.likes?.length) {
        await check(
          admin.from('comment_likes').insert(
            c.likes.map((who) => ({ cluster_id: clusterId, comment_id: comment.id, user_id: ids[who] })),
          ),
        )
      }
    }
  }

  // ---- signals ----
  const signalIds = []
  for (const s of SIGNALS) {
    const clusterId = clusters[s.cluster]
    const resolved = s.status === 'resolved'
    const signal = await check(
      admin
        .from('signals')
        .insert({
          cluster_id: clusterId,
          author_id: ids[s.by],
          prompt: s.prompt,
          status: s.status,
          created_at: ago(s.at),
          resolved_at: resolved ? ago(s.replies[s.replies.length - 1].at) : null,
          resolved_by: resolved ? ids[s.by] : null,
        })
        .select('id')
        .single(),
    )
    signalIds.push(signal.id)
    await check(
      admin.from('signal_replies').insert(
        s.replies.map((r) => ({
          cluster_id: clusterId,
          signal_id: signal.id,
          author_id: ids[r.by],
          content: r.text,
          created_at: ago(r.at),
        })),
      ),
    )
  }

  // ---- meetup vote ----
  const meetup = await check(
    admin
      .from('meetups')
      .insert({
        cluster_id: clusters[MEETUP.cluster],
        created_by: ids[MEETUP.by],
        status: 'voting',
        voting_closes_at: ahead(MEETUP.closesIn),
        week_label: MEETUP.label,
        created_at: ago(MEETUP.createdAt),
      })
      .select('id')
      .single(),
  )
  for (const slot of MEETUP.slots) {
    const start = new Date(Date.now() + slot.inDays * DAY)
    start.setUTCHours(slot.hourUtc, 0, 0, 0)
    const row = await check(
      admin
        .from('meetup_slots')
        .insert({
          meetup_id: meetup.id,
          created_by: ids[MEETUP.by],
          starts_at: start.toISOString(),
          ends_at: new Date(start.getTime() + HOUR).toISOString(),
        })
        .select('id')
        .single(),
    )
    await check(
      admin
        .from('meetup_votes')
        .insert(slot.votes.map((who) => ({ meetup_id: meetup.id, slot_id: row.id, user_id: ids[who] }))),
    )
  }

  // ---- intro answers ----
  for (const clusterId of clusterIds) {
    const members = await check(
      admin
        .from('cluster_members')
        .select('user_id, intro_completed_at')
        .eq('cluster_id', clusterId)
        .not('intro_completed_at', 'is', null),
    )
    const done = new Set(members.map((m) => m.user_id))
    const rows = []
    for (const [name, answers] of Object.entries(INTROS)) {
      if (!done.has(ids[name])) continue
      answers.forEach((answer, i) =>
        rows.push({ cluster_id: clusterId, user_id: ids[name], question_id: i + 1, answer }),
      )
    }
    if (rows.length) await check(admin.from('intro_answers').upsert(rows))
  }

  // ---- notifications for the demo login ----
  for (const [i, n] of NOTIFICATIONS.entries()) {
    const payload = n.payload.message
      ? { message_id: messageIds[n.payload.message] }
      : n.payload.post
        ? { post_id: postIds[n.payload.post] }
        : { signal_id: signalIds[n.payload.signal] }
    await check(
      admin.from('notifications').insert({
        user_id: ids.diya,
        type: n.type,
        cluster_id: clusters[n.cluster],
        title: n.title,
        body: n.body ?? null,
        payload,
        created_at: ago(n.at),
        read_at: i < 2 ? null : ago(n.at - 10 * MIN),
      }),
    )
  }

  console.log(
    `Showcase: ${Object.keys(PROFILES).length} profile photos, ${messageTexts.length} chat messages, ${POSTS.length} posts, ${SIGNALS.length} signals, 1 meetup vote, ${NOTIFICATIONS.length + 2} notifications`,
  )
}
