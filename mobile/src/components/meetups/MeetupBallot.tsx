import { Pressable, Text, View } from 'react-native'
import { CheckIcon, MoonIcon, SunIcon } from 'phosphor-react-native'
import type { MeetupState } from '../../features/meetups'
import { useClusterOnAccent } from '../../lib/cluster-theme'
import { pluralize } from '../../lib/meetup'
import { formatSlotLabel, localSlotPeriod, slotVoteStatus } from '../../lib/slot-summary'
import { STATUS_PALETTE } from '../../lib/status-palette'
import { useResolvedScheme } from '../../lib/theme-choice'
import { radii, shadowShape } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { Avatar } from '../Avatar'

type Voter = { id: string; display_name: string | null; avatar_url: string | null; avatar_thumb_url?: string | null }

/** One card per proposed time. `picked` is a time the viewer has tapped but not
 * voted for yet; tapping their current vote clears it. */
export function MeetupBallot({
  state,
  members,
  selfId,
  picked,
  disabled,
  onPick,
}: {
  state: Pick<MeetupState, 'slots' | 'voters' | 'my_slot_id' | 'quorum'>
  members: Voter[]
  selfId: string | null
  picked: string | null
  disabled?: boolean
  onPick: (slotId: string | null) => void
}) {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const onAccent = useClusterOnAccent() ?? t.onPrimary
  const memberById = new Map(members.map((m) => [m.id, m]))

  return (
    <View style={{ gap: 12 }}>
      {state.slots.map((slot) => {
        const mine = slot.id === state.my_slot_id
        const checked = picked ? picked === slot.id : mine
        const voters = state.voters
          .filter((v) => v.slot_id === slot.id)
          .map((v) => memberById.get(v.user_id))
          .filter((m) => m !== undefined)
        const label = formatSlotLabel(slot.starts_at)
        const status = slotVoteStatus({ votes: slot.vote_count, quorum: state.quorum, mine, picked, checked })
        const period = localSlotPeriod(slot.starts_at)
        const late = period === 'late'
        const hint = late ? 'Late for you' : period === 'early' ? 'Early for you' : null
        const tint = late ? STATUS_PALETTE.amber[scheme] : STATUS_PALETTE.sky[scheme]
        const HintIcon = late ? MoonIcon : SunIcon
        const names = voters.map((m) => (m.id === selfId ? 'you' : (m.display_name ?? 'a member'))).join(', ')
        return (
          <Pressable
            key={slot.id}
            onPress={() => onPick(mine ? null : slot.id)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled: disabled ?? false }}
            accessibilityLabel={[
              label,
              hint,
              slot.vote_count > 0 ? `${pluralize(slot.vote_count, 'vote', 'votes')}${names ? ` from ${names}` : ''}` : null,
              status,
            ]
              .filter(Boolean)
              .join('. ')}
            style={{
              gap: 8,
              backgroundColor: t.surfaceRaised,
              borderWidth: 2,
              borderColor: checked ? t.primary : 'transparent',
              borderRadius: radii.xl,
              padding: 16,
              ...shadowShape,
              shadowColor: t.shadowColor,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>{label}</Text>
                {hint ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <HintIcon size={12} color={tint} weight="bold" />
                    <Text style={{ fontSize: 12, lineHeight: 16, color: tint }}>{hint}</Text>
                  </View>
                ) : null}
              </View>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  borderWidth: checked ? 0 : 1,
                  borderColor: t.outline,
                  backgroundColor: checked ? t.primary : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {checked ? <CheckIcon size={14} color={onAccent} weight="bold" /> : null}
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
              {voters.length > 0 ? (
                <View style={{ flexDirection: 'row' }}>
                  {voters.map((m, i) => (
                    <View
                      key={m.id}
                      style={{
                        marginStart: i === 0 ? 0 : -8,
                        borderWidth: 2,
                        borderColor: t.surfaceRaised,
                        borderRadius: radii.pill,
                        backgroundColor: t.surfaceRaised,
                      }}
                    >
                      <Avatar name={m.display_name ?? 'Member'} src={m.avatar_url} thumbSrc={m.avatar_thumb_url ?? m.avatar_url} size={28} />
                    </View>
                  ))}
                </View>
              ) : null}
              <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: voters.length > 0 ? 'right' : 'left' }}>
                {status}
              </Text>
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}
