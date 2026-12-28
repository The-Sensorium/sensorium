import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { CaretDownIcon, CaretUpIcon, MoonIcon, SunIcon } from 'phosphor-react-native'
import type { SlotMember, SlotMemberPreview } from '../../lib/meetup'
import { formatSlotTime, previewSlot, summarizeSlot } from '../../lib/slot-summary'
import { STATUS_PALETTE } from '../../lib/status-palette'
import { useResolvedScheme } from '../../lib/theme-choice'
import { radii } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { Avatar } from '../Avatar'

type Member = SlotMember & { avatar_thumb_url?: string | null }

/** How one proposed time suits the cluster: everyone's photo, a one-line
 * verdict, and each member's local time once opened. */
export function SlotSummary({ members, iso, selfId }: { members: Member[]; iso: string; selfId: string | null }) {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const [open, setOpen] = useState(false)
  const previews = previewSlot(members, iso)
  const { title, note } = summarizeSlot(previews, selfId)
  const tint = (period: SlotMemberPreview['period']) =>
    period === 'late' ? STATUS_PALETTE.amber[scheme] : period === 'early' ? STATUS_PALETTE.sky[scheme] : null
  const Caret = open ? CaretUpIcon : CaretDownIcon

  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}${note ? `. ${note}` : ''}. Local times for everyone`}
        style={({ pressed }) => ({ gap: 8, paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flexDirection: 'row' }}>
          {previews.map((m, i) => (
            <View
              key={m.id}
              style={{
                marginStart: i === 0 ? 0 : -8,
                borderWidth: 2,
                borderColor: tint(m.period) ?? t.surfaceRaised,
                borderRadius: radii.pill,
                backgroundColor: t.surfaceRaised,
              }}
            >
              <Avatar name={m.display_name ?? 'Member'} src={m.avatar_url} thumbSrc={m.avatar_thumb_url ?? m.avatar_url} size={28} />
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurface }}>{title}</Text>
            {note ? <Text style={{ fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }}>{note}</Text> : null}
          </View>
          <Caret size={18} color={t.onSurfaceVariant} />
        </View>
      </Pressable>
      {open ? (
        <View style={{ marginTop: 12, gap: 10 }}>
          {previews.map((m) => {
            const color = tint(m.period)
            const Icon = m.period === 'late' ? MoonIcon : SunIcon
            return (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar name={m.display_name ?? 'Member'} src={m.avatar_url} thumbSrc={m.avatar_thumb_url ?? m.avatar_url} size={28} />
                <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: t.onSurface }} numberOfLines={1}>
                  {m.id === selfId ? 'You' : (m.display_name ?? 'Member')}
                </Text>
                {color ? (
                  <View accessible accessibilityRole="image" accessibilityLabel={m.period === 'late' ? 'Late there' : 'Early there'}>
                    <Icon size={14} color={color} weight="bold" />
                  </View>
                ) : null}
                <Text style={{ fontSize: 13, lineHeight: 18, color: color ?? t.onSurfaceVariant, fontVariant: ['tabular-nums'] }}>
                  {m.time && m.timezone ? `${m.day} ${formatSlotTime(iso, m.timezone)}` : 'No timezone set'}
                </Text>
              </View>
            )
          })}
        </View>
      ) : null}
    </View>
  )
}
