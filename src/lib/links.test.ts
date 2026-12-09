import { parseLinks } from './links'

describe('parseLinks', () => {
  it('returns plain text untouched', () => {
    expect(parseLinks('hello world')).toEqual([{ type: 'text', value: 'hello world' }])
  })

  it('links https urls', () => {
    expect(parseLinks('see https://example.com now')).toEqual([
      { type: 'text', value: 'see ' },
      { type: 'link', value: 'https://example.com', href: 'https://example.com' },
      { type: 'text', value: ' now' },
    ])
  })

  it('prefixes www with https', () => {
    expect(parseLinks('go to www.example.com/a')).toEqual([
      { type: 'text', value: 'go to ' },
      { type: 'link', value: 'www.example.com/a', href: 'https://www.example.com/a' },
    ])
  })

  it('handles uppercase WWW', () => {
    expect(parseLinks('go to WWW.EXAMPLE.COM')).toEqual([
      { type: 'text', value: 'go to ' },
      { type: 'link', value: 'WWW.EXAMPLE.COM', href: 'https://WWW.EXAMPLE.COM' },
    ])
  })

  it('trims trailing punctuation', () => {
    const parts = parseLinks('read https://example.com/a, then (see https://example.com/b).')
    expect(parts).toEqual([
      { type: 'text', value: 'read ' },
      { type: 'link', value: 'https://example.com/a', href: 'https://example.com/a' },
      { type: 'text', value: ', then (see ' },
      { type: 'link', value: 'https://example.com/b', href: 'https://example.com/b' },
      { type: 'text', value: ').' },
    ])
  })

  it('does not link non-http schemes', () => {
    expect(parseLinks('run javascript:alert(1)')).toEqual([
      { type: 'text', value: 'run javascript:alert(1)' },
    ])
  })

  it('handles empty input', () => {
    expect(parseLinks('')).toEqual([{ type: 'text', value: '' }])
  })
})

describe('parseLinks extra coverage', () => {
  it('links plain http urls too', () => {
    expect(parseLinks('http://example.com/x')).toEqual([
      { type: 'link', value: 'http://example.com/x', href: 'http://example.com/x' },
    ])
  })

  it('links adjacent urls with no text between them', () => {
    expect(parseLinks('https://a.test https://b.test')).toEqual([
      { type: 'link', value: 'https://a.test', href: 'https://a.test' },
      { type: 'text', value: ' ' },
      { type: 'link', value: 'https://b.test', href: 'https://b.test' },
    ])
  })

  it('keeps punctuation that is inside the url and strips only the tail', () => {
    expect(parseLinks('see https://example.com/a?x=1&y=2!')).toEqual([
      { type: 'text', value: 'see ' },
      { type: 'link', value: 'https://example.com/a?x=1&y=2', href: 'https://example.com/a?x=1&y=2' },
      { type: 'text', value: '!' },
    ])
  })

  it('strips a closing bracket in parentheses', () => {
    expect(parseLinks('(https://example.com/a)')).toEqual([
      { type: 'text', value: '(' },
      { type: 'link', value: 'https://example.com/a', href: 'https://example.com/a' },
      { type: 'text', value: ')' },
    ])
  })

  it('strips trailing quotes', () => {
    expect(parseLinks('"https://example.com/a"')).toEqual([
      { type: 'text', value: '"' },
      { type: 'link', value: 'https://example.com/a', href: 'https://example.com/a' },
      { type: 'text', value: '"' },
    ])
  })

  it('does not link ftp or other schemes', () => {
    expect(parseLinks('ftp://example.com/a')).toEqual([
      { type: 'text', value: 'ftp://example.com/a' },
    ])
  })

  it('resets the global pattern between calls', () => {
    const first = parseLinks('https://a.test then https://b.test')
    const second = parseLinks('https://a.test then https://b.test')
    expect(first).toEqual(second)
    expect(second.filter((p) => p.type === 'link')).toHaveLength(2)
  })
})
