import { describe, expect, it } from 'vitest'
import {
  filterMentionCandidates,
  matchesEveryone,
  parseMentionQuery,
  parseMentions,
  type MentionMember,
} from './mentions'

const members: MentionMember[] = [
  { id: 'u1', display_name: 'Diya Mendez' },
  { id: 'u2', display_name: 'Briana Mention' },
  { id: 'u3', display_name: 'Casey' },
]

describe('parseMentions', () => {
  it('returns a single text part for content without mentions', () => {
    expect(parseMentions('hello world', members)).toEqual([{ type: 'text', value: 'hello world' }])
  })

  it('highlights a full display name mention case-insensitively', () => {
    expect(parseMentions('Hey @diya mendez!', members)).toEqual([
      { type: 'text', value: 'Hey' },
      { type: 'mention', prefix: ' ', name: 'diya mendez', id: 'u1' },
      { type: 'text', value: '!' },
    ])
  })

  it('keeps the word-boundary character as plain text before the chip', () => {
    expect(parseMentions('say (@Briana Mention) now', members)).toEqual([
      { type: 'text', value: 'say ' },
      { type: 'mention', prefix: '(', name: 'Briana Mention', id: 'u2' },
      { type: 'text', value: ') now' },
    ])
  })

  it('does not match mid-word @', () => {
    expect(parseMentions('email me@Casey now', members)).toEqual([
      { type: 'text', value: 'email me@Casey now' },
    ])
  })

  it('does not match a name that continues into another word', () => {
    expect(parseMentions('@Caseywood is not Casey', members)).toEqual([
      { type: 'text', value: '@Caseywood is not Casey' },
    ])
  })

  it('does not match a shorter prefix of a longer name', () => {
    expect(parseMentions('@Diya is shorthand?', members)).toEqual([
      { type: 'text', value: '@Diya is shorthand?' },
    ])
  })

  it('matches a name at the very start and end of content', () => {
    expect(parseMentions('@Casey', members)).toEqual([
      { type: 'mention', prefix: '', name: 'Casey', id: 'u3' },
    ])
    expect(parseMentions('x@Casey', members)).toEqual([
      { type: 'text', value: 'x@Casey' },
    ])
  })

  it('handles multiple mentions in one message', () => {
    const parts = parseMentions('@Diya Mendez and @Casey hi', members)
    expect(parts.filter((p) => p.type === 'mention')).toHaveLength(2)
  })

  it('returns text only when there are no members', () => {
    expect(parseMentions('@Diya Mendez', [])).toEqual([{ type: 'text', value: '@Diya Mendez' }])
  })
})

describe('parseMentionQuery', () => {
  it('returns the query after a bare @ at a boundary', () => {
    expect(parseMentionQuery('hi @di', 6)).toEqual({ start: 3, end: 6, query: 'di' })
  })

  it('returns an empty query for a bare @', () => {
    expect(parseMentionQuery('hi @', 4)).toEqual({ start: 3, end: 4, query: '' })
  })

  it('returns null when the caret is before the @', () => {
    expect(parseMentionQuery('hi @di', 3)).toBeNull()
  })

  it('returns null when the token already contains whitespace', () => {
    expect(parseMentionQuery('hi @di men', 9)).toBeNull()
  })

  it('ignores mid-word @', () => {
    expect(parseMentionQuery('email me@di', 11)).toBeNull()
  })

  it('uses the last boundary @ before the caret', () => {
    expect(parseMentionQuery('@casey and @di', 15)).toEqual({ start: 11, end: 15, query: 'di' })
  })

  it('returns null without looping when a leading @ token contains whitespace', () => {
    expect(parseMentionQuery('@Rio Mendez', 12)).toBeNull()
    expect(parseMentionQuery('@di men @Rio Mendez more', 24)).toBeNull()
  })

  it('returns an empty query for a lone @ without looping', () => {
    expect(parseMentionQuery('@', 1)).toEqual({ start: 0, end: 1, query: '' })
  })
})

describe('filterMentionCandidates', () => {
  it('excludes the caller and matches case-insensitively', () => {
    const result = filterMentionCandidates('di', members, 'u1')
    expect(result.map((m) => m.id)).toEqual([])
    const all = filterMentionCandidates('', members, 'u0')
    expect(all).toHaveLength(3)
  })

  it('puts prefix matches before substring matches', () => {
    const result = filterMentionCandidates(
      'al',
      [
        { id: 'b', display_name: 'Mala' },
        { id: 'a', display_name: 'Alma' },
      ],
      'u0',
    )
    expect(result.map((m) => m.id)).toEqual(['a', 'b'])
  })

  it('limits results', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `x${i}`, display_name: `Person ${i}` }))
    expect(filterMentionCandidates('', many, 'u0')).toHaveLength(8)
  })
})

describe('parseMentions @everyone', () => {
  it('parses a broadcast token with its prefix', () => {
    expect(parseMentions('Hi @everyone!', members)).toEqual([
      { type: 'text', value: 'Hi' },
      { type: 'everyone', prefix: ' ', name: 'everyone' },
      { type: 'text', value: '!' },
    ])
  })

  it('matches case-insensitively at the start and end of content', () => {
    expect(parseMentions('@Everyone', members)).toEqual([
      { type: 'everyone', prefix: '', name: 'Everyone' },
    ])
    expect(parseMentions('say (@EVERYONE)!', members)).toEqual([
      { type: 'text', value: 'say ' },
      { type: 'everyone', prefix: '(', name: 'EVERYONE' },
      { type: 'text', value: ')!' },
    ])
  })

  it('does not match mid-word @ or a longer token', () => {
    expect(parseMentions('email me@everyone now', members)).toEqual([
      { type: 'text', value: 'email me@everyone now' },
    ])
    expect(parseMentions('@everyoneelse is not a broadcast', members)).toEqual([
      { type: 'text', value: '@everyoneelse is not a broadcast' },
    ])
  })

  it('parses a broadcast with no members present', () => {
    expect(parseMentions('Hi @everyone', [])).toEqual([
      { type: 'text', value: 'Hi' },
      { type: 'everyone', prefix: ' ', name: 'everyone' },
    ])
  })

  it('wins over a member literally named Everyone', () => {
    const withEveryone = [...members, { id: 'u9', display_name: 'Everyone' }]
    expect(parseMentions('Hi @Everyone', withEveryone)).toEqual([
      { type: 'text', value: 'Hi' },
      { type: 'everyone', prefix: ' ', name: 'Everyone' },
    ])
  })

  it('parses a broadcast alongside member mentions', () => {
    const parts = parseMentions('Hi @everyone and @Casey', members)
    expect(parts).toEqual([
      { type: 'text', value: 'Hi' },
      { type: 'everyone', prefix: ' ', name: 'everyone' },
      { type: 'text', value: ' and' },
      { type: 'mention', prefix: ' ', name: 'Casey', id: 'u3' },
    ])
  })
})

describe('matchesEveryone', () => {
  it('matches empty and prefix queries case-insensitively', () => {
    expect(matchesEveryone('')).toBe(true)
    expect(matchesEveryone('eve')).toBe(true)
    expect(matchesEveryone('EVERY')).toBe(true)
  })

  it('rejects non-prefix queries', () => {
    expect(matchesEveryone('everyone!')).toBe(false)
    expect(matchesEveryone('all')).toBe(false)
    expect(matchesEveryone('rio')).toBe(false)
  })
})

describe('parseMentions extra coverage', () => {
  it('returns a single empty text part for empty content', () => {
    expect(parseMentions('', members)).toEqual([{ type: 'text', value: '' }])
  })

  it('escapes regex metacharacters in display names', () => {
    const special = [{ id: 'dot', display_name: 'A.B' }]
    expect(parseMentions('hi @A.B!', special)).toEqual([
      { type: 'text', value: 'hi' },
      { type: 'mention', prefix: ' ', name: 'A.B', id: 'dot' },
      { type: 'text', value: '!' },
    ])
  })

  it('matches the longest display name first', () => {
    const nested = [
      { id: 'short', display_name: 'Diya' },
      { id: 'long', display_name: 'Diya Mendez' },
    ]
    expect(parseMentions('@Diya Mendez', nested)).toEqual([
      { type: 'mention', prefix: '', name: 'Diya Mendez', id: 'long' },
    ])
  })

  it('parses multiple broadcast tokens', () => {
    expect(parseMentions('Hi @everyone and @everyone!', members)).toEqual([
      { type: 'text', value: 'Hi' },
      { type: 'everyone', prefix: ' ', name: 'everyone' },
      { type: 'text', value: ' and' },
      { type: 'everyone', prefix: ' ', name: 'everyone' },
      { type: 'text', value: '!' },
    ])
  })

  it('treats punctuation as a word boundary after a broadcast', () => {
    expect(parseMentions('@everyone, listen', members)).toEqual([
      { type: 'everyone', prefix: '', name: 'everyone' },
      { type: 'text', value: ', listen' },
    ])
  })
})

describe('parseMentionQuery extra coverage', () => {
  it('returns the last token when several @ tokens precede the caret', () => {
    expect(parseMentionQuery('@a @b', 5)).toEqual({ start: 3, end: 5, query: 'b' })
  })

  it('reads the token when the caret sits mid-word', () => {
    expect(parseMentionQuery('hello @diy rest', 10)).toEqual({ start: 6, end: 10, query: 'diy' })
  })

  it('returns null once the token has a trailing space', () => {
    expect(parseMentionQuery('hi @ ', 5)).toBeNull()
  })

  it('returns null for a caret past a completed mention with a space', () => {
    expect(parseMentionQuery('@Casey is here', 12)).toBeNull()
  })
})

describe('filterMentionCandidates extra coverage', () => {
  it('trims whitespace queries and sorts alphabetically', () => {
    expect(filterMentionCandidates('   ', members, 'u0').map((m) => m.id)).toEqual(['u2', 'u3', 'u1'])
    expect(filterMentionCandidates('   ', members, 'u1').map((m) => m.id)).toEqual(['u2', 'u3'])
  })

  it('matches substrings case-insensitively', () => {
    expect(filterMentionCandidates('MENDEZ', members, 'u0').map((m) => m.id)).toEqual(['u1'])
  })

  it('returns an empty list when nothing matches', () => {
    expect(filterMentionCandidates('zzz', members, 'u0')).toEqual([])
  })

  it('orders equal-prefix names by locale', () => {
    const result = filterMentionCandidates(
      'al',
      [
        { id: 'long', display_name: 'Alma' },
        { id: 'short', display_name: 'Al' },
      ],
      'u0',
    )
    expect(result.map((m) => m.id)).toEqual(['short', 'long'])
  })
})

describe('matchesEveryone extra coverage', () => {
  it('trims whitespace around the query', () => {
    expect(matchesEveryone('  eve  ')).toBe(true)
    expect(matchesEveryone('   ')).toBe(true)
  })
})
