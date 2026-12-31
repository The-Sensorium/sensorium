import { useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { ArrowLeftIcon, CheckIcon } from 'phosphor-react-native'
import {
  useCluster,
  useMyMembership,
  useIntroQuestions,
  usePreviousIntroAnswers,
  useSubmitIntroAnswers,
} from '../../../../src/features/introductions'
import { useMemberIntroAnswers } from '../../../../src/features/cluster'
import { useAuth } from '../../../../src/auth-context'
import { radii, shadowShape } from '../../../../src/lib/theme-tokens'
import { useTheme } from '../../../../src/lib/use-theme'
import { ClusterThemeProvider } from '../../../../src/lib/cluster-theme'
import {
  Card,
  Field,
  LoadingView,
  PrimaryButton,
  Screen,
} from '../../../../src/components/ui'
import { useClusterBack } from '../../../../src/lib/use-cluster-back'

export default function IntroductionsScreen() {
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  return (
    <ClusterThemeProvider clusterId={clusterId || null}>
      <IntroductionsScreenContent />
    </ClusterThemeProvider>
  )
}

function IntroductionsScreenContent() {
  const t = useTheme()
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  const goBack = useClusterBack({ pathname: '/cluster/[clusterId]/room', params: { clusterId } })
  const auth = useAuth()
  const authUserId = auth.state === 'signedIn' ? auth.userId : null
  const cluster = useCluster(clusterId || null)
  const membership = useMyMembership(clusterId || null)
  const questions = useIntroQuestions(clusterId !== '')
  const ownAnswers = useMemberIntroAnswers(clusterId || null, authUserId)
  const previousAnswers = usePreviousIntroAnswers(clusterId || null, ownAnswers.data?.length === 0)

  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [prefilled, setPrefilled] = useState(false)
  const [savedArrivedLate, setSavedArrivedLate] = useState(false)
  const [formShown, setFormShown] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = useSubmitIntroAnswers()
  const seededRef = useRef(false)
  const touchedRef = useRef(false)

  useEffect(() => {
    seededRef.current = false
    touchedRef.current = false
    setAnswers({})
    setPrefilled(false)
    setSavedArrivedLate(false)
    setFormShown(false)
  }, [clusterId])

  useEffect(() => {
    if (seededRef.current) return
    const own = ownAnswers.data ?? []
    if (touchedRef.current) {
      if (own.length > 0) setSavedArrivedLate(true)
      return
    }
    const previous = previousAnswers.data ?? []
    const rows = own.length > 0 ? own : previous
    if (rows.length === 0) return
    setAnswers(Object.fromEntries(rows.map((r) => [r.question_id, r.answer])))
    setPrefilled(own.length === 0)
    // Only this cluster's answers settle the form, so they still win if they arrive late.
    seededRef.current = own.length > 0
  }, [ownAnswers.data, previousAnswers.data])

  const loading = cluster.isLoading || membership.isLoading || questions.isLoading || ownAnswers.isLoading

  // Earlier answers are optional: once the form is on screen, a late fetch
  // (such as after a reconnect) must not swap it for the loader mid-typing.
  useEffect(() => {
    if (!loading && !previousAnswers.isLoading) setFormShown(true)
  }, [clusterId, loading, previousAnswers.isLoading])

  const isEdit = (ownAnswers.data ?? []).length > 0

  const backButton = (
    <Pressable
      onPress={goBack}
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={8}
      style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 12, minHeight: 48, paddingRight: 16, marginBottom: 12 }}
    >
      <ArrowLeftIcon size={18} color={t.primary} weight="bold" />
      <Text style={{ fontSize: 15, fontWeight: '600', color: t.primary }}>Back</Text>
    </Pressable>
  )

  if (loading || (previousAnswers.isLoading && !formShown)) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    )
  }

  if (!cluster.data) {
    return (
      <Screen>
        {backButton}
        <Card plain>
          <Text style={{ fontSize: 14, textAlign: 'center', color: t.onSurfaceVariant }}>
            This cluster isn’t available to you.
          </Text>
        </Card>
      </Screen>
    )
  }

  const questionCount = questions.data?.length ?? 0
  const answeredCount = (questions.data ?? []).filter((q) => (answers[q.id] ?? '').trim().length > 0).length
  const allAnswered = questionCount > 0 && answeredCount === questionCount

  function restoreSaved() {
    setAnswers(Object.fromEntries((ownAnswers.data ?? []).map((r) => [r.question_id, r.answer])))
    seededRef.current = true
    setSavedArrivedLate(false)
  }

  // Saving refetches this cluster's answers too; those are not a conflict.
  const offerSaved = savedArrivedLate && !submit.isPending && !submit.isSuccess

  async function handleSubmit() {
    if (!allAnswered || !clusterId) return
    setError(null)
    try {
      await submit.mutateAsync({ clusterId, answers })
      router.replace({ pathname: '/cluster/[clusterId]/room', params: { clusterId } })
    } catch {
      setError('Something went wrong saving your answers. Please try again.')
    }
  }

  const saveBar = (
    <View>
      {offerSaved ? (
        <View accessibilityLiveRegion="polite">
          <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
            You already answered these for this cluster. Saving now replaces those answers.
          </Text>
          <Pressable
            onPress={restoreSaved}
            accessibilityRole="button"
            accessibilityLabel="Use my saved answers"
            style={{ alignSelf: 'flex-start', justifyContent: 'center', minHeight: 48 }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>Use my saved answers</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ fontSize: 14, color: t.error, marginBottom: 8 }}>{error}</Text>
      ) : null}
      <Text style={{ marginBottom: 8, fontSize: 12, textAlign: 'center', color: t.onSurfaceVariant }}>
        {answeredCount} of {questionCount} answered
      </Text>
      <PrimaryButton
        title={isEdit ? 'Save changes' : 'Save introductions'}
        loadingTitle="Saving…"
        loading={submit.isPending}
        disabled={!allAnswered}
        quietDisabled
        onPress={() => void handleSubmit()}
      />
    </View>
  )

  return (
    <Screen avoiding footer={saveBar}>
      {backButton}
      <Text accessibilityRole="header" style={{ fontSize: 24, lineHeight: 30, fontWeight: '600', color: t.onSurface }}>
        {isEdit ? 'Edit your introductions' : 'Tell your cluster who you are'}
      </Text>
      <Text style={{ marginTop: 6, marginBottom: 20, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
        Your answers show on your profile in your cluster{' '}
        <Text style={{ fontWeight: '700', color: t.primary }}>{cluster.data.name}</Text>. Answer all {questionCount} to finish.
        {prefilled && !isEdit ? ' We filled in your answers from another cluster. Change anything you like before you save.' : ''}
      </Text>

      {(questions.data ?? []).map((q, i) => (
        <View
          key={q.id}
          style={{
            backgroundColor: t.surfaceRaised,
            borderRadius: radii.xl,
            padding: 20,
            marginBottom: 16,
            ...shadowShape,
            shadowColor: t.shadowColor,
          }}
        >
          <Text
            style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurface }}
            accessibilityLabel={`${i + 1}. ${q.prompt} (required)`}
          >
            {i + 1}. {q.prompt}{' '}
            <Text style={{ color: t.error }} aria-hidden={true}>
              *
            </Text>
          </Text>
          <View style={{ marginTop: 12 }}>
            <Field
              label=""
              accessibilityLabel={q.prompt}
              value={answers[q.id] ?? ''}
              onChangeText={(v) => {
                touchedRef.current = true
                setAnswers((a) => ({ ...a, [q.id]: v }))
              }}
              maxLength={1000}
              multiline
              numberOfLines={3}
              placeholder="Write a few honest sentences…"
              autoCapitalize="sentences"
              style={{ minHeight: 88, textAlignVertical: 'top' }}
            />
          </View>
          {(answers[q.id] ?? '').trim() ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <CheckIcon size={12} color={t.onSurfaceVariant} weight="bold" />
              <Text style={{ fontSize: 12, color: t.onSurfaceVariant }}>Answered</Text>
            </View>
          ) : null}
        </View>
      ))}
    </Screen>
  )
}
