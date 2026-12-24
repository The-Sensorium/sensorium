import { useState } from 'react'
import { Keyboard, Platform, Pressable, Text, View } from 'react-native'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { CalendarDotsIcon } from 'phosphor-react-native'
import { formatDob, latestDob, parseISODate, toISODate } from '../../lib/onboarding-draft'
import { radii, spacing } from '../../lib/theme-tokens'
import { useResolvedScheme } from '../../lib/theme-choice'
import { useTheme } from '../../lib/use-theme'
import { PickerSheet } from '../PickerSheet'

const EARLIEST_DOB = new Date(1900, 0, 1)
const START_AGE = 25

/** Uses day, month and year wheels on both platforms: a calendar hides the
 * year behind its header and leaves people paging through months. */
export function DobField({ value, onChange }: { value: string; onChange: (dob: string) => void }) {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const [iosValue, setIosValue] = useState<Date | null>(null)
  const maxDob = latestDob()
  const label = value ? formatDob(value) : ''

  function openPicker() {
    Keyboard.dismiss()
    const initial = parseISODate(value) ?? new Date(new Date().getFullYear() - START_AGE, 0, 1)
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initial,
        mode: 'date',
        display: 'spinner',
        minimumDate: EARLIEST_DOB,
        maximumDate: maxDob,
        // The dialog's default button color comes from the activity theme, which
        // keeps its launch-time colors when the app switches light or dark.
        positiveButton: { textColor: t.onSurface },
        negativeButton: { textColor: t.onSurface },
        onValueChange: (_event, selected) => onChange(toISODate(selected)),
      })
      return
    }
    setIosValue(initial)
  }

  return (
    <View style={{ marginBottom: spacing.gutter }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface, marginBottom: 6 }}>
        Date of birth
        <Text style={{ color: t.error }}> *</Text>
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? `Date of birth, ${label}, double tap to change` : 'Select your date of birth'}
        accessibilityHint="Opens the date picker"
        onPress={openPicker}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: t.surfaceContainer,
          borderWidth: 1,
          borderColor: t.outlineVariant,
          borderRadius: radii.md,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      >
        <CalendarDotsIcon size={18} color={t.onSurfaceVariant} />
        <Text style={{ flex: 1, fontSize: 16, color: label ? t.onSurface : t.onSurfaceVariant }}>
          {label || 'Select your date of birth'}
        </Text>
      </Pressable>
      {iosValue ? (
        <PickerSheet
          title="Date of birth"
          onClose={() => setIosValue(null)}
          onDone={() => {
            onChange(toISODate(iosValue))
            setIosValue(null)
          }}
        >
          <DateTimePicker
            value={iosValue}
            mode="date"
            display="spinner"
            themeVariant={scheme}
            minimumDate={EARLIEST_DOB}
            maximumDate={maxDob}
            onValueChange={(_event, selected) => setIosValue(selected)}
          />
        </PickerSheet>
      ) : null}
    </View>
  )
}
