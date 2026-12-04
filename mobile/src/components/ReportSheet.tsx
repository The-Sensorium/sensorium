import { useState, type ReactNode } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { CheckCircleIcon, CheckIcon } from 'phosphor-react-native'
import { useAuth } from '../auth-context'
import { REPORT_REASONS, useBlockUser, useIsBlocked, useIsMuted, useMuteUser, useReportMember, type ReportReason } from '../features/moderation'
import { useReportComment, useReportPost } from '../features/posts'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { FormSheet, SheetBottomInset, SheetFooter } from './FormSheet'
import { PrimaryButton } from './ui'

const REPORT_ERRORS: Record<string, string> = {
  duplicate_report: 'You already have an open report against this member.',
  cannot_report_self: 'You cannot report yourself.',
  message_not_reportable: 'That message can no longer be reported.',
  post_not_reportable: 'That post can no longer be reported.',
  comment_not_reportable: 'That comment can no longer be reported.',
  not_a_member: 'Both you and the member you are reporting must be active in this cluster.',
  details_required: 'Please describe what happened.',
  details_too_long: 'The details are too long. Please keep them under 2000 characters.',
  account_inactive: 'Your account is restricted right now and cannot submit reports.',
  report_rate_limited: 'You have submitted a lot of reports recently. Please wait a little before reporting again.',
}

/** Report form as a FormSheet, rendered by the transparent `report` route.
 * Reasons are compact chips so the whole form usually fits above the
 * keyboard. */
export function ReportSheet({
  onClose,
  clusterId,
  target,
  messageId,
  contentTarget,
}: {
  onClose: () => void
  clusterId: string
  target: { id: string; name: string }
  messageId?: string
  contentTarget?: { kind: 'post' | 'comment'; id: string }
}) {
  const t = useTheme()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const reportMember = useReportMember()
  const reportPost = useReportPost(clusterId)
  const reportComment = useReportComment(clusterId)
  const auth = useAuth()
  const selfId = auth.state === 'signedIn' ? auth.userId : null
  const isSelf = selfId !== null && target.id === selfId
  const muted = useIsMuted(contentTarget ? null : target.id)
  const muteUser = useMuteUser()
  const blocked = useIsBlocked(contentTarget ? null : target.id)
  const blockUser = useBlockUser()
  const title = contentTarget ? `Report ${contentTarget.kind}` : 'Report member'
  const hasDetails = details.trim().length > 0
  const subject = contentTarget ? `this ${contentTarget.kind}` : target.name

  async function handleSubmit() {
    if (!reason || !hasDetails) return
    setError(null)
    setSubmitting(true)
    try {
      if (contentTarget?.kind === 'post') {
        await reportPost.mutateAsync({ postId: contentTarget.id, reason, details: details.trim() })
      } else if (contentTarget?.kind === 'comment') {
        await reportComment.mutateAsync({ commentId: contentTarget.id, reason, details: details.trim() })
      } else {
        await reportMember.mutateAsync({
          clusterId,
          targetUserId: target.id,
          reason,
          details: details.trim(),
          messageId,
        })
      }
      setSubmitted(true)
    } catch (e) {
      const raw = e instanceof Error ? e.message : ''
      setError(REPORT_ERRORS[raw] ?? 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormSheet title={submitted ? 'Report submitted' : title} onClose={onClose}>
        {submitted ? (
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <CheckCircleIcon size={28} color={t.primary} weight="fill" />
              <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                Thanks. Our moderators will review your report about {subject}.
              </Text>
            </View>
            {!muted && !isSelf ? (
              <SecondaryAction
                label={`Also mute ${target.name} (only you)`}
                accessibilityLabel={`Also mute ${target.name}`}
                pending={muteUser.isPending}
                onPress={() => muteUser.mutate({ targetUserId: target.id, displayName: target.name })}
              />
            ) : null}
            {muteUser.isError ? <ErrorText>Couldn’t mute {target.name}. Try again.</ErrorText> : null}
            {!blocked && !isSelf ? (
              <SecondaryAction
                label={`Also block ${target.name}`}
                accessibilityLabel={`Also block ${target.name}`}
                pending={blockUser.isPending}
                onPress={() => blockUser.mutate({ targetUserId: target.id, displayName: target.name })}
              />
            ) : null}
            {blockUser.isError ? <ErrorText>Couldn’t block {target.name}. Try again.</ErrorText> : null}
            <View style={{ marginTop: 4 }}>
              <PrimaryButton title="Done" onPress={onClose} />
            </View>
            <SheetBottomInset />
          </ScrollView>
        ) : (
          <>
            <ScrollView
              style={{ flexShrink: 1 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 }}
            >
              <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                Why are you reporting {subject}?
              </Text>
              <View accessibilityRole="radiogroup" style={{ marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {REPORT_REASONS.map((r) => (
                  <ReasonChip key={r.value} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />
                ))}
              </View>
            </ScrollView>
            <SheetFooter>
              <TextInput
                value={details}
                onChangeText={setDetails}
                maxLength={2000}
                multiline
                accessibilityLabel="Details"
                placeholder="What happened? Add details for our moderators"
                placeholderTextColor={t.onSurfaceVariant}
                style={{
                  backgroundColor: t.surfaceContainer,
                  borderWidth: 1,
                  borderColor: t.outlineVariant,
                  borderRadius: radii.md,
                  paddingHorizontal: 14,
                  paddingTop: 12,
                  paddingBottom: 12,
                  fontSize: 14,
                  lineHeight: 20,
                  minHeight: 48,
                  maxHeight: 112,
                  textAlignVertical: 'top',
                  color: t.onSurface,
                }}
              />
              {error ? <ErrorText alert>{error}</ErrorText> : null}
              <PrimaryButton
                title="Submit report"
                loadingTitle="Submitting..."
                loading={submitting}
                disabled={!reason || !hasDetails}
                onPress={() => void handleSubmit()}
              />
            </SheetFooter>
          </>
        )}
    </FormSheet>
  )
}

function ReasonChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      hitSlop={{ top: 2, bottom: 2 }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderWidth: 1,
        borderColor: selected ? t.primary : t.outlineVariant,
        backgroundColor: selected ? t.surfaceContainer : 'transparent',
        borderRadius: radii.pill,
        paddingHorizontal: 16,
        minHeight: 44,
      }}
    >
      {selected ? <CheckIcon size={16} weight="bold" color={t.primary} /> : null}
      <Text style={{ fontSize: 14, lineHeight: 20, color: selected ? t.onSurface : t.onSurfaceVariant, fontWeight: selected ? '600' : '400' }}>
        {label}
      </Text>
    </Pressable>
  )
}

function SecondaryAction({
  label,
  accessibilityLabel,
  pending,
  onPress,
}: {
  label: string
  accessibilityLabel: string
  pending: boolean
  onPress: () => void
}) {
  const t = useTheme()
  return (
    <Pressable
      disabled={pending}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{
        borderWidth: 1,
        borderColor: t.outlineVariant,
        borderRadius: radii.pill,
        paddingHorizontal: 16,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pending ? 0.6 : 1,
      }}
    >
      <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>{label}</Text>
    </Pressable>
  )
}

function ErrorText({ children, alert }: { children: ReactNode; alert?: boolean }) {
  const t = useTheme()
  return (
    <Text accessibilityRole={alert ? 'alert' : undefined} style={{ fontSize: 14, lineHeight: 20, color: t.error }}>
      {children}
    </Text>
  )
}
