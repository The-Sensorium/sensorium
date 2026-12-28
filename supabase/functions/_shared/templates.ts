// Email templates sent by the send-emails function (moderation lifecycle and
// cluster formed). The layout mirrors the auth templates in
// supabase/templates/*.html (Sign Up Confirmation, Reset Password, Password
// changed): table layout for Outlook and Gmail, logo and tagline header, a
// white rounded card on the #fff8f6 page, the #9d3d1c pill CTA with a
// paste-the-link fallback, and the "Sent by Sensorium" footer. Keep the two in
// step when either changes.
//
// Rules: no mailto:, no "reply" or "email us" wording (outbound-only sender),
// no staff identity, no internal moderation notes or enforcement detail.

export type TemplateId =
  | 'message-hidden'
  | 'warning-issued'
  | 'account-suspended'
  | 'account-banned'
  | 'restriction-lifted'
  | 'report-received'
  | 'report-resolved'
  | 'appeal-received'
  | 'appeal-resolved'
  | 'cluster-formed'

export interface TemplateParams {
  display_name?: string
  reason?: string
  outcome?: 'actioned' | 'dismissed'
  expires_at?: string
  appeal_url?: string
  accepted?: boolean
  response?: string
  cluster_name?: string
  cluster_url?: string
}

export interface RenderedEmail {
  subject: string
  html: string
}

const SITE_URL = 'https://www.thesensoriumapp.com'
const TAGLINE = 'A new way to make friends.'
const FONT = "font-family:'Plus Jakarta Sans',-apple-system,'Segoe UI',Arial,sans-serif;"
const MUTED = '#8a726b'
const BORDER = '#eedfda'

/** Builds the full email: subject, hidden inbox preview line, and the branded
 * page around the card content. */
function email(subject: string, preheader: string, card: string): RenderedEmail {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>${esc(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#fff8f6;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#fff8f6;">
      <tr>
        <td align="center" style="padding:40px 16px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;">
            <tr>
              <td align="center" style="padding:0 0 24px;">
                <img src="${SITE_URL}/logo.png" width="168" height="160" alt="Sensorium" style="display:block;width:168px;height:auto;border:0;" />
                <div style="padding-top:10px;${FONT}font-size:14px;color:#802908;">${TAGLINE}</div>
              </td>
            </tr>
            <tr>
              <td style="background-color:#ffffff;border:1px solid ${BORDER};border-radius:24px;padding:40px 36px;">
                ${card}
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:24px 8px 0;">
                <p style="margin:0;${FONT}font-size:12px;line-height:18px;color:${MUTED};">
                  Sent by <a href="${SITE_URL}" style="color:#9d3d1c;text-decoration:none;font-weight:600;">Sensorium</a>
                  &nbsp;&#183;&nbsp; ${TAGLINE}<br />
                  <a href="${SITE_URL}" style="color:${MUTED};text-decoration:underline;">thesensoriumapp.com</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
  return { subject, html }
}

function heading(text: string): string {
  return `<h1 style="margin:0 0 12px;${FONT}font-size:24px;line-height:32px;font-weight:700;color:#3a0b00;">${text}</h1>`
}

function body(text: string): string {
  return `<p style="margin:0 0 16px;${FONT}font-size:16px;line-height:24px;color:#56423c;">${text}</p>`
}

/** Pill button plus the paste-the-link fallback box, as in the auth emails. */
function cta(url: string, label: string): string {
  const href = esc(url)
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                  <tr>
                    <td align="center" style="padding:12px 0 8px;">
                      <a href="${href}" style="display:inline-block;background-color:#9d3d1c;color:#ffffff;${FONT}font-size:15px;font-weight:700;line-height:20px;text-decoration:none;padding:14px 36px;border-radius:9999px;mso-padding-alt:0;">${label}</a>
                    </td>
                  </tr>
                </table>
                <div style="margin:20px 0 0;background-color:#fff1ec;border:1px solid ${BORDER};border-radius:16px;padding:16px 18px;">
                  <p style="margin:0;${FONT}font-size:13px;line-height:20px;color:${MUTED};">
                    Button not working? Paste this link into your browser:<br />
                    <a href="${href}" style="color:#9d3d1c;text-decoration:underline;word-break:break-all;">${href}</a>
                  </p>
                </div>`
}

/** Closing note under a divider, like the auth emails' "ignore this" line. */
function footnote(lines: string[]): string {
  return `<div style="margin:24px 0 0;border-top:1px solid ${BORDER};padding-top:20px;">
                  <p style="margin:0;${FONT}font-size:13px;line-height:20px;color:${MUTED};">${lines.join('<br />')}</p>
                </div>`
}

function esc(value: string | undefined): string {
  if (value === undefined) return ''
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

const greeting = (name?: string) => (name ? `Hi ${esc(name)},` : 'Hi,')

export function renderEmail(template: TemplateId, params: TemplateParams): RenderedEmail {
  switch (template) {
    case 'message-hidden':
      return email(
        'Your message was hidden',
        'A message you sent did not follow our community guidelines.',
        heading('Your message was hidden') +
          body(
            `${greeting(params.display_name)} A message you sent was hidden because it did not follow our community guidelines.`,
          ),
      )

    case 'warning-issued':
      return email(
        'A warning was issued on your account',
        'Please review the community guidelines to avoid further action.',
        heading('A warning was issued on your account') +
          body(
            `${greeting(params.display_name)} Please review the community guidelines to avoid further action.`,
          ),
      )

    case 'account-suspended': {
      const resumes = params.expires_at ? formatDate(params.expires_at) : null
      const expiry = resumes ? ` Your access resumes on ${resumes}.` : ''
      return email(
        'Your account has been temporarily suspended',
        resumes ? `Your access resumes on ${resumes}.` : "Your account can't be used for a while.",
        heading('Your account has been temporarily suspended') +
          body(`${greeting(params.display_name)} We're sorry, but your account can't be used for a while.${expiry}`) +
          (params.appeal_url ? cta(params.appeal_url, 'View your status and appeal') : '') +
          footnote(['If you think this is a mistake, you can appeal through the app.']),
      )
    }

    case 'account-banned':
      return email(
        'Your account has been permanently banned',
        'Your account can no longer use Sensorium. You can appeal this decision.',
        heading('Your account has been permanently banned') +
          body(
            `${greeting(params.display_name)} Your account can no longer use Sensorium. If you think this is a mistake, you can appeal.`,
          ) +
          (params.appeal_url ? cta(params.appeal_url, 'Appeal this decision') : '') +
          footnote(['Appeals are reviewed by our team and we will email you once a decision is made.']),
      )

    case 'restriction-lifted':
      return email(
        'Your account is active again',
        'Your account is no longer restricted. Thanks for your patience.',
        heading('Your account is active again') +
          body(`${greeting(params.display_name)} Your account is no longer restricted. Thanks for your patience.`),
      )

    case 'report-received':
      return email(
        'We received your report',
        'Thanks for letting us know. Your report will be reviewed by the team.',
        heading('We received your report') +
          body(
            `${greeting(params.display_name)} Thanks for letting us know. Your report is in our queue and will be reviewed by the team.`,
          ) +
          footnote(['We do not share the outcome of a report with you to protect everyone involved.']),
      )

    case 'report-resolved': {
      const outcome =
        params.outcome === 'actioned'
          ? 'The team reviewed your report and took action.'
          : 'The team reviewed your report and decided no action was needed.'
      return email(
        'Update on your report',
        outcome,
        heading('Update on your report') +
          body(`${greeting(params.display_name)} ${outcome}`) +
          footnote(['We keep the details of a decision private to protect everyone involved.']),
      )
    }

    case 'appeal-received':
      return email(
        'We received your appeal',
        'Your appeal is in review. We will email you once a decision has been made.',
        heading('We received your appeal') +
          body(
            `${greeting(params.display_name)} Your appeal is in review. We will email you once a decision has been made.`,
          ) +
          (params.appeal_url ? cta(params.appeal_url, 'View your appeal') : ''),
      )

    case 'appeal-resolved': {
      const verdict = params.accepted
        ? 'Your appeal was accepted and your account is active again.'
        : 'Your appeal was reviewed, but the decision on your account stands.'
      return email(
        params.accepted ? 'Your appeal was accepted' : 'Update on your appeal',
        verdict,
        heading('Update on your appeal') +
          body(`${greeting(params.display_name)} ${verdict}`) +
          (params.response ? body(`The team wrote: ${esc(params.response)}`) : '') +
          (params.appeal_url ? cta(params.appeal_url, 'View your appeal') : ''),
      )
    }

    case 'cluster-formed': {
      const name = esc(params.cluster_name ?? 'Your cluster')
      return email(
        'Your cluster is ready',
        `${params.cluster_name ?? 'Your cluster'} is open. Come say hello.`,
        heading('Your cluster is ready') +
          body(
            `${greeting(params.display_name)} ${name} is open. Say hello, and answer the intro questions when you are ready.`,
          ) +
          (params.cluster_url ? cta(params.cluster_url, 'Open your cluster') : ''),
      )
    }

    default:
      throw new Error(`Unknown email template: ${template satisfies never}`)
  }
}
