import { useState } from 'react'
import { FlatList, Modal, Pressable, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { COUNTRIES, countryName } from '../../lib/countries'
import { defaultTimeZone } from '../../lib/timezones'
import { formatDob, latestDob, MIN_AGE, toISODate, type OnboardingDraft } from '../../lib/onboarding-draft'
import { radii, spacing } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { Field } from '../ui'
import { PronounField } from '../PronounField'
import { TimezonePicker } from '../TimezonePicker'
import { DobField } from './DobField'

function CountryField({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const t = useTheme()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const filtered = q ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(q)) : COUNTRIES

  return (
    <View style={{ marginBottom: spacing.gutter }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface, marginBottom: 6 }}>
        Country
        <Text style={{ color: t.error }}> *</Text>
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value ? `Country, ${countryName(value)}, double tap to change` : 'Select your country'}
        accessibilityHint="Opens the country picker"
        onPress={() => {
          setQuery('')
          setOpen(true)
        }}
        style={{
          backgroundColor: t.surfaceContainer,
          borderWidth: 1,
          borderColor: t.outlineVariant,
          borderRadius: radii.md,
          paddingHorizontal: 16,
          paddingVertical: 12,
          minHeight: 48,
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontSize: 16, lineHeight: 24, color: value ? t.onSurface : t.onSurfaceVariant }}>
          {value ? countryName(value) : 'Select your country…'}
        </Text>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: t.background }}>
          <View style={{ padding: spacing.gutter }}>
            <Field label="Search" value={query} onChangeText={setQuery} placeholder="Start typing…" />
          </View>
          <FlatList
            data={filtered}
            keyExtractor={(c) => c.code}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={7}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onChange(item.code)
                  setOpen(false)
                }}
                style={{ paddingHorizontal: spacing.containerMargin, paddingVertical: 12, minHeight: 48, justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 16, lineHeight: 24, color: t.onSurface }}>{item.name}</Text>
              </Pressable>
            )}
          />
          <Pressable
            onPress={() => setOpen(false)}
            style={{ padding: spacing.gutter, minHeight: 48, justifyContent: 'center', alignItems: 'center' }}
          >
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.primary }}>Close</Text>
          </Pressable>
        </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  )
}

export function StepProfile({
  draft,
  patch,
}: {
  draft: OnboardingDraft
  patch: (updates: Partial<OnboardingDraft>) => void
}) {
  const t = useTheme()
  const detected = defaultTimeZone()

  return (
    <View>
      <Text style={{ fontSize: 22, fontWeight: '600', color: t.onSurface }}>
        Tell us about yourself
      </Text>
      <Text style={{ marginTop: 4, fontSize: 14, color: t.onSurfaceVariant, marginBottom: 16 }}>
        This is how you’ll appear to the people in your clusters.
      </Text>
      <Field
        label="Display name"
        required
        value={draft.displayName}
        onChangeText={(displayName) => patch({ displayName })}
        maxLength={60}
        placeholder="How should people call you?"
        autoCapitalize="words"
      />
      <PronounField value={draft.pronouns} onChange={(pronouns) => patch({ pronouns })} />
      <DobField value={draft.dob} onChange={(dob) => patch({ dob })} />
      <Text style={{ fontSize: 12, color: t.onSurfaceVariant, marginTop: -8, marginBottom: 16 }}>
        You must be at least {MIN_AGE} (born on or before {formatDob(toISODate(latestDob()))}). It can’t be changed later.
        Only your birth year is ever shown to cluster members.
      </Text>
      <CountryField value={draft.countryCode} onChange={(countryCode) => patch({ countryCode })} />
      <View style={{ marginBottom: spacing.gutter }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface, marginBottom: 6 }}>
          Timezone
          <Text style={{ color: t.error }}> *</Text>
        </Text>
        <TimezonePicker value={draft.timezone} onChange={(timezone) => patch({ timezone })} />
        <Text style={{ fontSize: 12, color: t.onSurfaceVariant, marginTop: 6 }}>
          {detected
            ? `Detected ${detected} from your device. Cluster members see your local time.`
            : 'Cluster members see your local time.'}
        </Text>
      </View>
    </View>
  )
}
