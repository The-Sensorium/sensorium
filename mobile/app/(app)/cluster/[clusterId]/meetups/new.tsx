import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { CalendarDotsIcon, ClockIcon, PlusIcon } from 'phosphor-react-native'
import DateTimePicker from '@react-native-community/datetimepicker'
import { useAuth } from '../../../../../src/auth-context'
import { TrashIcon } from '../../../../../src/components/TrashIcon'
import { useClusterMembers } from '../../../../../src/features/matching'
import { useCreateMeetup } from '../../../../../src/features/meetups'
import { ClusterSectionHeader } from '../../../../../src/components/ClusterMenu'
import { SlotSummary } from '../../../../../src/components/meetups/SlotSummary'
import { ClusterThemeProvider } from '../../../../../src/lib/cluster-theme'
import { PickerSheet } from '../../../../../src/components/PickerSheet'
import { TimezonePicker } from '../../../../../src/components/TimezonePicker'
import { mutateWithRetry } from '../../../../../src/lib/mutate-retry'
import { toErrorMessage } from '../../../../../src/lib/error'
import { errorHaptic, successHaptic } from '../../../../../src/lib/haptics'
import { radii } from '../../../../../src/lib/theme-tokens'
import { useTheme } from '../../../../../src/lib/use-theme'
import { useResolvedScheme } from '../../../../../src/lib/theme-choice'
import { Card, ErrorText, LoadingView, PrimaryButton, Screen } from '../../../../../src/components/ui'
import { MEETUP_ENABLED, MEETUP_MAX_SLOTS, MEETUP_SLOT_LENGTH_MS, defaultCustomStart, formatPillDate, isCustomSlotValid } from '../../../../../src/lib/meetup'
import { defaultTimeZone, isValidTimeZone, zonedDateInput, zonedTimeInput, zonedTimeToISO } from '../../../../../src/lib/timezones'

interface CustomRow {
  id: number
  day: Date | null
  time: Date | null
}

let lastRowId = 0

function newRow(day: Date | null = null, time: Date | null = null): CustomRow {
  lastRowId += 1
  return { id: lastRowId, day, time }
}

function defaultRow(): CustomRow {
  // Prefill next Saturday 7pm local; the picker edits day and time separately.
  const start = defaultCustomStart()
  return newRow(start, start)
}

/** Prominent pill control that opens the native date/time picker. */
function PickerPill({
  icon,
  name,
  label,
  muted,
  onPress,
}: {
  icon: ReactNode
  name: string
  label: string
  muted: boolean
  onPress: () => void
}) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${label}`}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: t.surfaceLow,
        borderRadius: radii.md,
        paddingHorizontal: 8,
        minHeight: 48,
        justifyContent: 'center',
      }}
    >
      {icon}
      <Text
        numberOfLines={1}
        style={{ fontSize: 15, lineHeight: 22, fontWeight: muted ? '400' : '600', color: muted ? t.onSurfaceVariant : t.onSurface }}
      >
        {label}
      </Text>
    </Pressable>
  )
}

/** Ballot builder: the proposer adds 2-5 custom times, each previewed per member. */
export default function NewMeetupScreen() {
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  return (
    <ClusterThemeProvider clusterId={clusterId || null}>
      <NewMeetupScreenContent />
    </ClusterThemeProvider>
  )
}

function NewMeetupScreenContent() {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  const id = MEETUP_ENABLED ? clusterId || null : null
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const create = useCreateMeetup(id)
  const members = useClusterMembers(id)

  const deviceZone = useMemo(() => defaultTimeZone(), [])
  const selfMember = (members.data ?? []).find((m) => m.id === userId) ?? null
  const profileZone =
    selfMember && typeof selfMember.timezone === 'string' && isValidTimeZone(selfMember.timezone)
      ? selfMember.timezone
      : null
  const [zoneOverride, setZoneOverride] = useState('')
  const activeZone = zoneOverride || profileZone || deviceZone || 'UTC'

  const [rows, setRows] = useState<CustomRow[]>(() => [defaultRow()])
  const [touched, setTouched] = useState(false)
  const [picker, setPicker] = useState<{ index: number; mode: 'date' | 'time'; value: Date } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const maxDay = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 7)
    return d
  }, [])

  // While the ballot is still pristine, re-seed the prefill in the profile
  // zone once the roster arrives so the default reads naturally there.
  useEffect(() => {
    if (touched || !profileZone || profileZone === (deviceZone || 'UTC')) return
    const iso = defaultCustomStart().toISOString()
    const day = zonedDateInput(iso, profileZone)
    const time = zonedTimeInput(iso, profileZone)
    if (day && time) setRows([newRow(new Date(`${day}T${time}:00`), new Date(`${day}T${time}:00`))])
  }, [touched, profileZone, deviceZone])

  const pad2 = (n: number) => String(n).padStart(2, '0')
  const rowStates = useMemo(() => rows.map((row) => {
    if (!row.day || !row.time) return { row, iso: null as string | null, valid: false }
    const day = `${row.day.getFullYear()}-${pad2(row.day.getMonth() + 1)}-${pad2(row.day.getDate())}`
    const time = `${pad2(row.time.getHours())}:${pad2(row.time.getMinutes())}`
    const iso = zonedTimeToISO(day, time, activeZone)
    return { row, iso, valid: iso ? isCustomSlotValid(iso) : false }
  }), [rows, activeZone])
  const validSlots = useMemo(() => {
    const out: Array<{ starts_at: string; ends_at: string }> = []
    for (const s of rowStates) {
      if (s.valid && s.iso) {
        out.push({
          starts_at: s.iso,
          ends_at: new Date(new Date(s.iso).getTime() + MEETUP_SLOT_LENGTH_MS).toISOString(),
        })
      }
    }
    return out
  }, [rowStates])
  const canPropose = validSlots.length >= 2 && validSlots.length <= MEETUP_MAX_SLOTS

  function changeRows(updater: (cur: CustomRow[]) => CustomRow[]) {
    setTouched(true)
    setRows(updater)
  }

  function applyPickerValue(index: number, mode: 'date' | 'time', value: Date) {
    changeRows((cur) => cur.map((row, i) => {
      if (i !== index) return row
      return mode === 'date' ? { ...row, day: value } : { ...row, time: value }
    }))
  }

  function openPicker(index: number, mode: 'date' | 'time') {
    const row = rows[index]
    setPicker({
      index,
      mode,
      value: (mode === 'date' ? row?.day : row?.time) ?? new Date(),
    })
  }

  function applyPicker() {
    if (!picker) return
    const { index, mode, value } = picker
    setPicker(null)
    applyPickerValue(index, mode, value)
  }

  function handlePickerValueChange(_event: unknown, selected: Date) {
    const current = picker
    setPicker(null)
    if (!selected || !current) return
    applyPickerValue(current.index, current.mode, selected)
  }

  async function handlePropose() {
    if (!canPropose || !clusterId) return
    setError(null)
    try {
      const earliest = Math.min(...validSlots.map((s) => new Date(s.starts_at).getTime()))
      await mutateWithRetry(() =>
        create.mutateAsync({ slots: validSlots, votingClosesAt: new Date(earliest - 3600_000).toISOString() }),
      )
      successHaptic()
      router.push({ pathname: '/cluster/[clusterId]/meetups', params: { clusterId } })
    } catch (err) {
      errorHaptic()
      setError(toErrorMessage(err, 'Could not propose the meetup'))
    }
  }

  const missing = 2 - validSlots.length
  const footer = (
    <View>
      <ErrorText message={error} />
      <PrimaryButton
        title={
          missing <= 0
            ? `Propose ${validSlots.length} times`
            : missing === 1
              ? 'Add 1 more time to propose'
              : 'Add 2 times to propose'
        }
        loading={create.isPending}
        disabled={!canPropose}
        onPress={() => void handlePropose()}
      />
    </View>
  )

  return (
    <Screen avoiding footer={members.isPending ? undefined : footer}>
      <ClusterSectionHeader title="Propose times" clusterId={clusterId} section="meetups" />
      {members.isPending ? (
        <LoadingView label="Loading members…" />
      ) : (
        <>
          <View style={{ marginBottom: 8 }}>
            <TimezonePicker inline value={activeZone} onChange={(tz) => { setTouched(true); setZoneOverride(tz) }} />
          </View>
          {members.isError && !members.data ? (
            <View style={{ marginBottom: 8 }}>
              <Text accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: t.error }}>
                Could not load members, so their local times are missing.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Try loading members again"
                onPress={() => void members.refetch()}
                style={{ minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' }}
              >
                <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.primary }}>Try again</Text>
              </Pressable>
            </View>
          ) : null}
          {rowStates.map(({ row, iso, valid }, index) => (
            <Card key={row.id}>
              <View testID="meetup-custom-row" style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <PickerPill
                    icon={<CalendarDotsIcon size={18} color={t.onSurfaceVariant} />}
                    name={`Day for time ${index + 1}`}
                    label={row.day ? formatPillDate(row.day, false) : 'Pick a day'}
                    muted={!row.day}
                    onPress={() => openPicker(index, 'date')}
                  />
                  <PickerPill
                    icon={<ClockIcon size={18} color={t.onSurfaceVariant} />}
                    name={`Start of time ${index + 1}`}
                    label={row.time ? row.time.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'Pick a time'}
                    muted={!row.time}
                    onPress={() => openPicker(index, 'time')}
                  />
                  {rows.length > 1 ? (
                    <Pressable
                      onPress={() => {
                        setPicker(null)
                        changeRows((cur) => cur.filter((r) => r.id !== row.id))
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove time ${index + 1}`}
                      hitSlop={4}
                      style={{ width: 40, height: 48, marginEnd: -8, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <TrashIcon size={18} color={t.onSurfaceVariant} />
                    </Pressable>
                  ) : null}
                </View>
                {row.day && row.time && !valid ? (
                  <Text style={{ fontSize: 12, lineHeight: 16, color: t.error }}>
                    Pick a time at least 3 hours out and within the next 7 days.
                  </Text>
                ) : null}
                {valid && iso && members.data?.length ? <SlotSummary members={members.data} iso={iso} selfId={userId} /> : null}
              </View>
            </Card>
          ))}
          {rows.length < MEETUP_MAX_SLOTS ? (
            <Pressable
              onPress={() => changeRows((cur) => [...cur, newRow()])}
              accessibilityRole="button"
              accessibilityLabel="Add another time"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: t.outlineVariant,
                borderRadius: radii.xl,
                minHeight: 56,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <PlusIcon size={16} color={t.primary} weight="bold" />
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.primary }}>
                Add another time
              </Text>
            </Pressable>
          ) : null}
          {picker && Platform.OS === 'ios' ? (
            <PickerSheet
              title={picker.mode === 'date' ? 'Pick a day' : 'Pick a time'}
              onClose={() => setPicker(null)}
              onDone={applyPicker}
            >
              <DateTimePicker
                value={picker.value}
                mode={picker.mode}
                display={picker.mode === 'date' ? 'inline' : 'spinner'}
                themeVariant={scheme}
                accentColor={t.primary}
                minimumDate={picker.mode === 'date' ? new Date() : undefined}
                maximumDate={picker.mode === 'date' ? maxDay : undefined}
                onValueChange={(_event, selected) => {
                  if (selected) setPicker((p) => (p ? { ...p, value: selected } : p))
                }}
                onDismiss={() => setPicker(null)}
              />
            </PickerSheet>
          ) : picker ? (
            <DateTimePicker
              value={picker.value}
              mode={picker.mode}
              display="default"
              minimumDate={picker.mode === 'date' ? new Date() : undefined}
              maximumDate={picker.mode === 'date' ? maxDay : undefined}
              onValueChange={handlePickerValueChange}
              onDismiss={() => setPicker(null)}
            />
          ) : null}
        </>
      )}
    </Screen>
  )
}
