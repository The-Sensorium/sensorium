import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { CheckIcon, HourglassIcon } from 'phosphor-react-native'
import type { Vote } from '../../features/votes'
import { errorHaptic, successHaptic } from '../../lib/haptics'
import { pluralize } from '../../lib/meetup'
import { radii } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { voteErrorMessage } from '../../lib/vote-error'
import { CountdownTimer } from '../CountdownTimer'
import { Card, PrimaryButton } from '../ui'

export type VoteChoice = 'yes' | 'no'

const CHOICES: { value: VoteChoice; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

/** An open governance vote. Picking an answer only selects it; the button
 * casts it, because a deciding vote closes the ballot at once. */
export function ActiveVoteCard({
  vote,
  myChoice,
  targetName,
  castCount,
  quorum,
  onVote,
}: {
  vote: Pick<Vote, 'id' | 'type' | 'name_suggestion' | 'closes_at'>
  myChoice: string | null
  targetName: string | null
  castCount: number
  quorum: number
  /** Resolves once the vote is cast and `myChoice` is up to date. */
  onVote: (voteId: string, choice: VoteChoice) => Promise<void>
}) {
  const t = useTheme()
  const [picked, setPicked] = useState<VoteChoice | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const selected = picked ?? myChoice
  const change = picked !== null && picked !== myChoice ? picked : null
  const replacing = vote.type === 'replace_member'

  async function submit(choice: VoteChoice) {
    setError(null)
    setPending(true)
    try {
      await onVote(vote.id, choice)
      successHaptic()
      setPicked(null)
    } catch (e) {
      errorHaptic()
      setError(voteErrorMessage(e, 'cast your vote'))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card>
      <Text style={{ fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, color: t.primary }}>
        {replacing ? 'Replace member' : 'Rename cluster'}
      </Text>
      <Text style={{ marginTop: 2, fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
        {replacing ? `Replace ${targetName ?? 'a member'}` : `Rename cluster to “${vote.name_suggestion}”`}
      </Text>
      <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.surfaceContainer, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start' }}>
        <HourglassIcon size={14} color={t.onSurfaceVariant} />
        <Text style={{ fontSize: 12, fontWeight: '600', color: t.onSurfaceVariant }}>
          Ends in <CountdownTimer deadline={vote.closes_at} />
        </Text>
      </View>

      <Text style={{ marginTop: 16, fontSize: 12, lineHeight: 16, fontWeight: '500', color: t.onSurfaceVariant }}>
        {`${pluralize(castCount, 'vote', 'votes')} cast, ${quorum} needed.${myChoice ? ' You can change yours until it closes.' : ''}`}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Your vote" style={{ marginTop: 12, flexDirection: 'row', gap: 8 }}>
        {CHOICES.map(({ value, label }) => {
          const checked = selected === value
          return (
            <Pressable
              key={value}
              disabled={pending}
              onPress={() => {
                setError(null)
                setPicked(value)
              }}
              accessibilityRole="radio"
              accessibilityLabel={value === myChoice ? `${label}, your current vote` : label}
              accessibilityState={{ checked, disabled: pending }}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                borderWidth: 1,
                borderColor: checked ? t.primary : t.outlineVariant,
                backgroundColor: checked ? t.surfaceContainer : 'transparent',
                borderRadius: radii.pill,
                paddingVertical: 12,
                minHeight: 48,
                opacity: pending ? 0.6 : 1,
              }}
            >
              {checked ? <CheckIcon size={16} color={t.primary} weight="bold" /> : null}
              <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>{label}</Text>
            </Pressable>
          )
        })}
      </View>
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ marginTop: 12, fontSize: 14, lineHeight: 20, color: t.error }}>
          {error}
        </Text>
      ) : null}
      {change ? (
        <View style={{ marginTop: 12 }}>
          <PrimaryButton
            title={`${myChoice ? 'Change vote to' : 'Vote'} ${change}`}
            loadingTitle="Voting…"
            loading={pending}
            onPress={() => void submit(change)}
          />
        </View>
      ) : null}
    </Card>
  )
}
