// Dynamic Expo config. app.json stays the base; this only resolves values
// that differ per environment. GOOGLE_SERVICES_JSON arrives on EAS as a
// secret file variable (a path on the runner) and falls back to the local
// gitignored copy on dev machines.
const sentryUploadConfigured = Boolean(
  process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT,
)

export default ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      '@sentry/react-native/expo',
      {
        url: 'https://sentry.io/',
        // Source-map upload reads these at build time. Leave them unset and the
        // native build still works, just without symbolicated stack traces.
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        disableAutoUpload: !sentryUploadConfigured,
      },
    ],
  ],
})
