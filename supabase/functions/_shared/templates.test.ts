import { describe, expect, it } from 'vitest'
import { renderEmail, type TemplateId } from './templates'

const ALL: TemplateId[] = [
  'message-hidden',
  'warning-issued',
  'account-suspended',
  'account-banned',
  'restriction-lifted',
  'report-received',
  'report-resolved',
  'appeal-received',
  'appeal-resolved',
  'cluster-formed',
]

describe('renderEmail', () => {
  it.each(ALL)('%s uses the branded layout of the auth emails', (id) => {
    const { subject, html } = renderEmail(id, { display_name: 'Diya' })
    expect(subject.length).toBeGreaterThan(0)
    expect(html).toContain(`<title>${subject}</title>`)
    expect(html).toContain('https://www.thesensoriumapp.com/logo.png')
    expect(html).toContain('A new way to make friends.')
    expect(html).toContain('Sent by <a href="https://www.thesensoriumapp.com"')
    expect(html).toContain('border-radius:24px')
    expect(html).toContain('Hi Diya,')
    expect(html).not.toMatch(/[–—]|mailto:/)
  })

  it('renders the cluster formed email with a button and a fallback link', () => {
    const { subject, html } = renderEmail('cluster-formed', {
      display_name: 'Diya',
      cluster_name: 'Aurora',
      cluster_url: 'https://www.thesensoriumapp.com/cluster/abc',
    })
    expect(subject).toBe('Your cluster is ready')
    expect(html).toContain('Aurora is open. Come say hello.')
    expect(html).toContain('>Open your cluster</a>')
    expect(html).toContain('Button not working? Paste this link into your browser:')
    expect(html.match(/href="https:\/\/www\.thesensoriumapp\.com\/cluster\/abc"/g)).toHaveLength(2)
  })

  it('escapes member-provided text', () => {
    const { html } = renderEmail('cluster-formed', {
      display_name: '<b>x</b>',
      cluster_name: 'A & "B"',
      cluster_url: 'https://www.thesensoriumapp.com/cluster/a?x=1&y="2"',
    })
    expect(html).not.toContain('<b>x</b>')
    expect(html).toContain('Hi &lt;b&gt;x&lt;/b&gt;,')
    expect(html).toContain('A &amp; &quot;B&quot; is open.')
    expect(html).toContain('href="https://www.thesensoriumapp.com/cluster/a?x=1&amp;y=&quot;2&quot;"')
  })

  it('omits the button and fallback when there is no link', () => {
    const { html } = renderEmail('appeal-received', {})
    expect(html).toContain('Hi,')
    expect(html).not.toContain('Button not working?')
  })

  it('keeps the suspension end date in the preview line', () => {
    const { html } = renderEmail('account-suspended', { expires_at: '2026-12-10T00:00:00Z' })
    expect(html).toMatch(/opacity:0;color:transparent;">Your access resumes on December (9|10), 2026\.<\/div>/)
  })
})
