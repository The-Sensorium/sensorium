// Generated from src/pages/legal/content.ts by scripts/sync-legal.mjs — do not edit.

export type LegalBlock =
  | { kind: 'p'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'email'; before: string; address: string; after: string }
  | { kind: 'table'; columns: string[]; rows: string[][] }

export interface LegalSection {
  title: string
  blocks: LegalBlock[]
}

export interface LegalDocument {
  title: string
  updated: string
  intro: string
  sections: LegalSection[]
}

export const TERMS_DOCUMENT: LegalDocument = {
  title: 'Terms of Service',
  updated: 'December 1, 2026',
  intro:
    'These Terms govern your use of Sensorium, a social platform that places you into a permanent group of eight people (“clusters”). By signing up you agree to these Terms. You must be at least 18 years old to use the service.',
  sections: [
    {
      title: '1. The service',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium matches you into a cluster by birth date or location and provides tools for that group to interact: chat, signals for help, and votes. Sensorium may change, suspend, or discontinue any feature at any time.',
        },
      ],
    },
    {
      title: '2. Your account',
      blocks: [
        {
          kind: 'p',
          text: 'You are responsible for keeping your account credentials safe and for everything done on your account. You must not share accounts or provide false information, including an incorrect date of birth.',
        },
      ],
    },
    {
      title: '3. Acceptable use',
      blocks: [
        { kind: 'p', text: 'You agree not to use Sensorium to:' },
        {
          kind: 'bullets',
          items: [
            'harass, threaten, or impersonate others;',
            'share illegal, hateful, or sexually explicit content;',
            'spam or abuse the reporting, voting, or messaging systems;',
            'attempt to breach Sensorium’s security or collect data about other members.',
          ],
        },
      ],
    },
    {
      title: '4. Your content',
      blocks: [
        {
          kind: 'p',
          text: 'You keep whatever rights you have in your own posts. You grant Sensorium a limited license to store, display, and distribute your content solely for providing the service. Sensorium may remove content or suspend accounts that its moderation team determines violate these Terms.',
        },
      ],
    },
    {
      title: '5. Moderation and enforcement',
      blocks: [
        {
          kind: 'p',
          text: 'Members can report other members or specific messages. A report is reviewed by Sensorium’s moderation team, which may dismiss it or take action. Actions Sensorium may take include hiding or restoring a reported message, issuing a warning, suspending an account for up to 7 days, or permanently banning an account. Permanent bans are applied by administrators.',
        },
        {
          kind: 'p',
          text: 'If your account is suspended or banned, you can sign in to a restricted-account screen that shows your status and any suspension expiry. If you believe a decision is wrong, you can appeal from inside the app. If your message is hidden or your account is warned or suspended, Sensorium notifies you in the app.',
        },
      ],
    },
    {
      title: '6. Termination',
      blocks: [
        {
          kind: 'p',
          text: 'You can leave a cluster or delete your account at any time from Settings. Sensorium may also suspend or terminate accounts for a breach of these Terms or to protect the community.',
        },
      ],
    },
    {
      title: '7. Disclaimers',
      blocks: [
        {
          kind: 'p',
          text: 'The service is provided “as is” and “as available.” To the extent permitted by law, Sensorium disclaims warranties about reliability, fitness, or uninterrupted availability, and its liability is limited to the amount you paid Sensorium (Sensorium is free today).',
        },
      ],
    },
    {
      title: '8. Your consumer rights',
      blocks: [
        {
          kind: 'p',
          text: 'Nothing in these Terms limits rights you have under the consumer law of the country you live in. Where those rights conflict with these Terms, your local law applies.',
        },
      ],
    },
    {
      title: '9. Governing law',
      blocks: [
        {
          kind: 'p',
          text: 'These Terms are governed by the laws of the Republic of India. If you live in a country whose consumer law gives you rights that cannot be waived, those rights still apply, and you can bring a claim in your local courts.',
        },
      ],
    },
    {
      title: '10. Changes & contact',
      blocks: [
        {
          kind: 'email',
          before:
            'Sensorium may update these Terms, and the current version always applies; continued use after a change means you accept them. Questions? ',
          address: 'support@thesensoriumapp.com',
          after: '',
        },
      ],
    },
  ],
}

export const PRIVACY_DOCUMENT: LegalDocument = {
  title: 'Privacy Policy',
  updated: 'December 1, 2026',
  intro:
    'Sensorium connects you with a small, permanent group of people (a “cluster”). This policy explains what personal data Sensorium collects, why, who it shares it with, how long it keeps it, and the choices you have. It covers the Sensorium website, the mobile app, and the services behind them. You must be at least 18 years old to use Sensorium.',
  sections: [
    {
      title: '1. What Sensorium collects',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium groups personal data by where it comes from.',
        },
        {
          kind: 'p',
          text: 'Information you give Sensorium:',
        },
        {
          kind: 'bullets',
          items: [
            'Account details: email address, password (stored by Sensorium’s authentication provider as a salted hash, never in plain text), display name, full date of birth, and country.',
            'Profile details you choose to add: avatar or photo, a short bio, and any other fields you fill in.',
            'Introduction answers: the answers you submit when a cluster forms, visible only to that cluster.',
            'Content you create: messages, replies, reactions, signals and their threads, votes, reports, appeals, and images or voice notes you send.',
            'Local Radius settings, if you enable that mode: an approximate location sent to Sensorium’s geocoding provider, plus the area, country, and radius derived from it. Your precise coordinates are not stored in your profile.',
          ],
        },
        {
          kind: 'p',
          text: 'Collected automatically:',
        },
        {
          kind: 'bullets',
          items: [
            'Device and connection data: IP address, device model and operating system, app version, language, and sign-in times.',
            'Push notification tokens issued by Expo and Firebase Cloud Messaging, linked to your account so Sensorium can deliver notifications.',
            'Usage and security records: which screens and features you use, session and authentication events, and bot-protection results from Cloudflare Turnstile.',
            'Crash and performance diagnostics reported by Google Play and, on iOS, by Apple. These can include device model, operating system version, app version, and a stack trace. Sensorium does not attach your name or email to crash reports.',
          ],
        },
        {
          kind: 'p',
          text: 'From other members:',
        },
        {
          kind: 'bullets',
          items: [
            'Reports about your account or messages, kept separately and shown only to Sensorium’s moderation team.',
          ],
        },
        {
          kind: 'p',
          text: 'From third parties:',
        },
        {
          kind: 'bullets',
          items: [
            'If you sign in with Google, Google tells Sensorium your email address and the basic profile information you approve on its consent screen.',
            'Sensorium’s geocoding provider returns a place name and country for the coordinates you send it. It does not receive your name or email.',
            'Sensorium’s GIF provider returns results for the term you type in the GIF picker. Sensorium sends the search term and does not link it to your account.',
          ],
        },
        {
          kind: 'p',
          text: 'What Sensorium does not collect:',
        },
        {
          kind: 'bullets',
          items: [
            'Sensorium does not track your precise location continuously or in the background. Location is used only when you choose Local Radius.',
            'Sensorium does not record voice or video calls.',
            'Sensorium does not use advertising identifiers and does not sell personal data.',
          ],
        },
      ],
    },
    {
      title: '2. How and why Sensorium uses it',
      blocks: [
        {
          kind: 'p',
          text: 'Each purpose below has a legal basis. Where Sensorium relies on consent you can withdraw it at any time, and where it relies on legitimate interests you can object.',
        },
        {
          kind: 'table',
          columns: ['Purpose', 'Data used', 'Legal basis', 'Retention'],
          rows: [
            [
              'Create your account, verify your email, and sign you in',
              'Account details, device and connection data',
              'Contract (GDPR Art. 6(1)(b))',
              'Until you delete your account',
            ],
            [
              'Match you into clusters by birth date or location',
              'Date of birth, country, Local Radius area and radius, age preferences',
              'Contract; consent for Local Radius',
              'Until you delete your account',
            ],
            [
              'Run cluster chat, signals, votes, introductions, and calls',
              'Content you create, profile details, call connection data',
              'Contract',
              'Until you delete your account or the content',
            ],
            [
              'Deliver push notifications',
              'Push token, account details, message preview',
              'Contract for essential notices; consent for optional notifications',
              'Until you delete your account or turn notifications off',
            ],
            [
              'Moderate content and handle reports and appeals',
              'Reports, reported content, moderation records',
              'Legitimate interests (member safety); legal obligation where a law requires action',
              '24 months, then personal identifiers are removed',
            ],
            [
              'Protect the service from abuse, spam, and automated signups',
              'IP address, device data, Turnstile results, usage records',
              'Legitimate interests (security); legal obligation for some records',
              '90 days',
            ],
            [
              'Send transactional email such as verification and moderation notices',
              'Email address, message content',
              'Contract; legal obligation for some notices',
              'Until you delete your account',
            ],
            [
              'Keep the product working and fix crashes',
              'Diagnostics, device data, usage records',
              'Legitimate interests (reliability)',
              '90 days',
            ],
            [
              'Meet legal, tax, and law-enforcement obligations',
              'Whatever the request or law requires',
              'Legal obligation',
              'As long as the law requires',
            ],
          ],
        },
      ],
    },
    {
      title: '3. Who Sensorium shares it with',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium shares personal data with the providers below so they can run part of the service. They act on Sensorium’s instructions as processors and may not use your data for their own purposes. Sensorium does not sell personal data and does not share it with advertisers.',
        },
        {
          kind: 'table',
          columns: ['Provider', 'What it does', 'Data involved', 'Location and safeguards'],
          rows: [
            [
              'Supabase',
              'Database, authentication, file storage, realtime messaging',
              'Account, profile, content, photos, voice notes, tokens',
              'United States (N. Virginia). DPA; standard contractual clauses where data leaves the EEA or UK',
            ],
            [
              'Vercel',
              'Hosts the Sensorium website, including the sign-in verification page',
              'IP address, device and page data, analytics events',
              'Global edge network, United States',
            ],
            [
              'LiveKit',
              'Voice and video for cluster calls',
              'Call connection metadata; audio and video are not recorded',
              'Global, routed to the region nearest the caller',
            ],
            [
              'BigDataCloud',
              'Turns approximate coordinates into a place and country',
              'Approximate coordinates; no name or email',
              'Australia and the United States. Contractual safeguards',
            ],
            [
              'Expo and Firebase Cloud Messaging (Google)',
              'Deliver push notifications',
              'Push token, notification content, device data',
              'United States. DPA; SCCs',
            ],
            [
              'KLIPY',
              'GIF search in the message composer',
              'Your search term, the GIF you select, and your IP address',
              'United States. Contractual safeguards',
            ],
            [
              'Resend',
              'Sends transactional email',
              'Email address, email content',
              'United States. DPA; SCCs',
            ],
            [
              'Cloudflare',
              'Turnstile bot protection on signup',
              'IP address, device and browser signals',
              'Global edge network. DPA; SCCs',
            ],
            [
              'Google',
              'Sign in with Google',
              'Email address and approved profile data',
              'United States. DPA; SCCs',
            ],
            [
              'Google Play and Apple',
              'App distribution, crash and performance reports',
              'Device data, app version, diagnostics',
              'United States. DPA; SCCs',
            ],
          ],
        },
        {
          kind: 'p',
          text: 'Sensorium may also disclose personal data where the law requires it, for example in response to a valid court order or a lawful request from a regulator, or where it needs to establish or defend a legal claim. If Sensorium confirms child sexual abuse material, it reports it to the National Center for Missing and Exploited Children in the United States or the relevant regional authority, as described in the Child Safety Standards.',
        },
        {
          kind: 'p',
          text: 'Sensorium does not share your data with other members except through the features you use: your profile and introduction answers are visible to your cluster, and reports are visible only to Sensorium’s moderation team.',
        },
      ],
    },
    {
      title: '4. Where your data is stored and transferred',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium’s providers are mostly in the United States and the European Union, so your data may be processed outside the country you live in.',
        },
        {
          kind: 'p',
          text: 'For members in the EEA, the UK, or Switzerland, Sensorium relies on the European Commission Standard Contractual Clauses and the UK International Data Transfer Addendum with the providers that offer them, together with the EU-US Data Privacy Framework where a provider is certified.',
        },
        {
          kind: 'email',
          before: 'You can ask Sensorium for a copy of the safeguards it relies on by emailing ',
          address: 'support@thesensoriumapp.com',
          after: '.',
        },
      ],
    },
    {
      title: '5. Who is responsible',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium is operated by Emmanuel Mathew, an independent developer based in India (“Sensorium”). Under the EU and UK GDPR, Sensorium is the data controller for the personal data described in this policy.',
        },
        {
          kind: 'p',
          text: 'Sensorium is based in India and is offered to members in many countries, so more than one privacy law can apply to the same data. This policy is written to meet the strictest of them.',
        },
        {
          kind: 'email',
          before: 'Privacy questions and data requests: ',
          address: 'support@thesensoriumapp.com',
          after: '.',
        },
      ],
    },
    {
      title: '6. How long Sensorium keeps it',
      blocks: [
        {
          kind: 'p',
          text: 'Section 3 sets out how long Sensorium keeps each category. In addition:',
        },
        {
          kind: 'bullets',
          items: [
            'Account, profile, and content: deleted when you delete your account, except content that belongs to other members (for example a reply in someone else’s signal), which is removed from display and detached from your identity.',
            'Moderation records: kept up to 24 months so Sensorium can recognise repeat abuse, after which personal identifiers are removed and the audit trail is kept in anonymised form.',
            'Backups: where Sensorium’s providers keep rolling backups, they are overwritten on the provider’s own schedule rather than kept indefinitely.',
            'Legal holds: where a law, a court order, or an open investigation requires it, Sensorium keeps the specific records involved for longer and limit access to them.',
          ],
        },
        {
          kind: 'p',
          text: 'You can delete your account at any time from Settings.',
        },
        {
          kind: 'email',
          before:
            'If you cannot sign in (for example, you lost access to your account), email ',
          address: 'support@thesensoriumapp.com',
          after:
            " from your account email address with the subject 'Delete my account' and Sensorium will delete your account and associated data.",
        },
      ],
    },
    {
      title: '7. Your rights',
      blocks: [
        {
          kind: 'p',
          text: 'Depending on where you live, you have some or all of the following rights.',
        },
        {
          kind: 'bullets',
          items: [
            'Access: a copy of the personal data Sensorium holds about you.',
            'Correction: fix data that is wrong or incomplete. You can edit most of it in Settings.',
            'Deletion: delete your account and the content you own from Settings, or by emailing Sensorium.',
            'Restriction and objection: ask Sensorium to pause or stop processing, including processing based on its legitimate interests.',
            'Portability: receive a machine-readable copy of the data you gave Sensorium.',
            'Withdraw consent: turn off Local Radius or notifications at any time, without affecting processing that already happened.',
            'Non-discrimination: Sensorium will not penalise you for exercising a right.',
          ],
        },
        {
          kind: 'email',
          before:
            'To exercise any of these, email ',
          address: 'support@thesensoriumapp.com',
          after:
            ' from your account address or use the in-app controls. Sensorium responds within 30 days.',
        },
        {
          kind: 'p',
          text: 'If you are in the EEA or the UK, you can complain to your national supervisory authority.',
        },
      ],
    },
    {
      title: '8. Cookies and trackers',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium does not run advertising or cross-site tracking and does not use advertising identifiers.',
        },
        {
          kind: 'bullets',
          items: [
            'The app: no third-party analytics or advertising SDKs are embedded. Crash reporting comes from the app stores, as described in section 2.',
            'The website: the only analytics Sensorium runs is Vercel Analytics on the sign-in verification page. It is cookieless and reports aggregate page views and device categories, not individual profiles.',
            'Strictly necessary storage: the web app stores your session so you stay signed in. This is required to provide the service and is not used for tracking.',
          ],
        },
        {
          kind: 'p',
          text: 'Because Sensorium does not use non-essential cookies or trackers, it does not show a cookie banner. If one is added in future, Sensorium will ask for consent first and update this policy.',
        },
      ],
    },
    {
      title: '9. Security and breaches',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium uses access controls, encryption in transit, private storage buckets with short-lived signed links, and row-level security in its database so a member can only read data they are entitled to. No service is perfectly secure.',
        },
        {
          kind: 'p',
          text: 'If a breach affects your personal data, Sensorium notifies the relevant regulator within the time the law allows (72 hours under the GDPR) and tells you without undue delay where the breach is likely to put you at risk.',
        },
      ],
    },
    {
      title: '10. Age',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium is for adults. You must be at least 18. Sensorium asks for your date of birth at signup and restricts accounts below 18. Sensorium does not knowingly collect data from children; if it learns an account belongs to someone under 18, it deactivates the account and deletes the data, subject to its child safety obligations.',
        },
      ],
    },
    {
      title: '11. Changes',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium may update this policy. The date at the top changes when it does, and for material changes Sensorium tells you in the app before they take effect.',
        },
      ],
    },
    {
      title: '12. Contact',
      blocks: [
        {
          kind: 'email',
          before: 'Questions about this policy? Reach out at ',
          address: 'support@thesensoriumapp.com',
          after: '.',
        },
      ],
    },
  ],
}

export const SAFETY_DOCUMENT: LegalDocument = {
  title: 'Child Safety Standards',
  updated: 'December 1, 2026',
  intro:
    'Sensorium is for adults only. This page sets out the standards Sensorium applies to child safety, how to report a concern, and what happens after a report.',
  sections: [
    {
      title: '1. 18+ only',
      blocks: [
        {
          kind: 'p',
          text: 'You must be at least 18 years old to use Sensorium. Sensorium collects date of birth at signup and restricts accounts that do not meet the minimum age. Only birth year is shown to other members.',
        },
      ],
    },
    {
      title: '2. How to report',
      blocks: [
        {
          kind: 'p',
          text: 'In the app you can report a member or a specific message. Reports go only to Sensorium’s moderation team.',
        },
        {
          kind: 'email',
          before:
            'You can also email ',
          address: 'support@thesensoriumapp.com',
          after:
            " with the subject 'Child safety concern' and include the profile name, date, and description.",
        },
      ],
    },
    {
      title: '3. What Sensorium does',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium’s moderation team reviews each report and may dismiss it or take action: hide or restore a message, issue a warning, suspend an account for up to 7 days, or permanently ban an account (bans applied by administrators). Sensorium notifies you in the app when your message is hidden or your account is warned or suspended. Suspended or banned accounts see a restricted screen with status and suspension expiry, and can appeal from inside the app.',
        },
      ],
    },
    {
      title: '4. Reports to authorities',
      blocks: [
        {
          kind: 'p',
          text: 'Sensorium complies with applicable child safety laws. Where it confirms CSAM, it reports it to the National Center for Missing and Exploited Children (NCMEC) in the US or the relevant regional authority, and it preserves evidence as required by law. Moderation records are retained up to 24 months to keep the community safe; if you delete your account Sensorium removes personal identifiers from those records rather than destroying the audit trail.',
        },
      ],
    },
    {
      title: '5. Prohibited content',
      blocks: [
        {
          kind: 'p',
          text: 'Child sexual abuse and exploitation (CSAE), including the sharing, solicitation, or sexualization of minors and any child sexual abuse material (CSAM), is prohibited on Sensorium. Sensorium removes CSAM after it obtains actual knowledge of it, under these standards and applicable law.',
        },
      ],
    },
    {
      title: '6. Contact',
      blocks: [
        {
          kind: 'email',
          before: 'Child safety point of contact: ',
          address: 'support@thesensoriumapp.com',
          after:
            '. This contact can speak to Sensorium’s enforcement and review procedures and take action.',
        },
      ],
    },
  ],
}
