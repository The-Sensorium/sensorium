import { describe, expect, it } from 'vitest'
import {
  getStartedStepStates,
  homeListError,
  isProfileSetUp,
  isProfileMissingError,
  ProfileMissingError,
  resolveOnboardingState,
  resolveProfileData,
  shouldShowFresh,
} from './home-gating'
import { isPermanentQueryError } from './query-retry'

describe('resolveProfileData', () => {
  it('returns the row when present', () => {
    expect(resolveProfileData({ id: 'u1' }, null)).toEqual({ id: 'u1' })
  })

  it('rethrows query errors unchanged', () => {
    const failure = new Error('network down')
    expect(() => resolveProfileData(null, failure)).toThrow(failure)
  })

  it('throws ProfileMissingError on an empty success so it is retried, never routed on', () => {
    expect(() => resolveProfileData(null, null)).toThrow(ProfileMissingError)
    expect(() => resolveProfileData(undefined, null)).toThrow(ProfileMissingError)
  })

  it('identifies the missing error', () => {
    expect(isProfileMissingError(new ProfileMissingError())).toBe(true)
    expect(isProfileMissingError(new Error('other'))).toBe(false)
    expect(isProfileMissingError(null)).toBe(false)
  })

  it('identifies a duck-typed missing error across realms', () => {
    const dupe = new Error('Profile not found')
    dupe.name = 'ProfileMissingError'
    expect(isProfileMissingError(dupe)).toBe(true)
  })

  it('stays retryable under the global retry classifier', () => {
    expect(isPermanentQueryError(new ProfileMissingError())).toBe(false)
  })
})

describe('resolveOnboardingState', () => {
  it('reports complete when the timestamp is set, even on a background refetch error', () => {
    expect(
      resolveOnboardingState({
        isPending: false,
        isError: true,
        profileMissing: false,
        onboardingCompletedAt: '2026-01-01T00:00:00Z',
      }),
    ).toBe('complete')
  })

  it('reports loading while there is no data yet, including retry backoff and offline pauses', () => {
    expect(
      resolveOnboardingState({
        isPending: true,
        isError: false,
        profileMissing: false,
        onboardingCompletedAt: undefined,
      }),
    ).toBe('loading')
  })

  it('reports error instead of incomplete when the fetch fails with no data', () => {
    expect(
      resolveOnboardingState({
        isPending: false,
        isError: true,
        profileMissing: false,
        onboardingCompletedAt: undefined,
      }),
    ).toBe('error')
  })

  it('reports incomplete for a missing row after retries so onboarding can bootstrap it', () => {
    expect(
      resolveOnboardingState({
        isPending: false,
        isError: true,
        profileMissing: true,
        onboardingCompletedAt: undefined,
      }),
    ).toBe('incomplete')
  })

  it('reports incomplete for a loaded profile without a timestamp', () => {
    expect(
      resolveOnboardingState({
        isPending: false,
        isError: false,
        profileMissing: false,
        onboardingCompletedAt: null,
      }),
    ).toBe('incomplete')
  })

  it('reports incomplete for a known-incomplete row despite a background refetch error', () => {
    expect(
      resolveOnboardingState({
        isPending: false,
        isError: true,
        profileMissing: false,
        onboardingCompletedAt: null,
      }),
    ).toBe('incomplete')
  })

  it('reports incomplete when there is no row and no error', () => {
    expect(
      resolveOnboardingState({
        isPending: false,
        isError: false,
        profileMissing: false,
        onboardingCompletedAt: undefined,
      }),
    ).toBe('incomplete')
  })
})

describe('shouldShowFresh', () => {
  it('keeps the steps for a queued member until every step is done', () => {
    const queued = {
      loading: false,
      listFailed: false,
      hasClusters: false,
      hasInvites: false,
      hasFormed: false,
      hasQueues: true,
    }
    expect(shouldShowFresh({ ...queued, stepsDone: false })).toBe(true)
    expect(shouldShowFresh({ ...queued, stepsDone: true })).toBe(false)
  })

  it('shows the get-started steps for a genuinely fresh account', () => {
    expect(
      shouldShowFresh({
        loading: false,
        listFailed: false,
        hasClusters: false,
        hasInvites: false,
        hasFormed: false,
        hasQueues: false,
        stepsDone: false,
      }),
    ).toBe(true)
  })

  it('hides the steps while any list is still loading', () => {
    expect(
      shouldShowFresh({
        loading: true,
        listFailed: false,
        hasClusters: false,
        hasInvites: false,
        hasFormed: false,
        hasQueues: false,
        stepsDone: false,
      }),
    ).toBe(false)
  })

  it('hides the steps when a list fetch failed instead of mimicking a new user', () => {
    expect(
      shouldShowFresh({
        loading: false,
        listFailed: true,
        hasClusters: false,
        hasInvites: false,
        hasFormed: false,
        hasQueues: false,
        stepsDone: false,
      }),
    ).toBe(false)
  })

  it('hides the steps when the user has clusters or invites', () => {
    expect(
      shouldShowFresh({
        loading: false,
        listFailed: false,
        hasClusters: true,
        hasInvites: false,
        hasFormed: false,
        hasQueues: false,
        stepsDone: false,
      }),
    ).toBe(false)
    expect(
      shouldShowFresh({
        loading: false,
        listFailed: false,
        hasClusters: false,
        hasInvites: true,
        hasFormed: false,
        hasQueues: false,
        stepsDone: false,
      }),
    ).toBe(false)
  })

  it('hides the steps when a cluster-formed banner is pending', () => {
    expect(
      shouldShowFresh({
        loading: false,
        listFailed: false,
        hasClusters: false,
        hasInvites: false,
        hasFormed: true,
        hasQueues: false,
        stepsDone: false,
      }),
    ).toBe(false)
  })
})

describe('homeListError', () => {
  it('returns an empty message when nothing failed', () => {
    expect(homeListError({ clustersError: false, invitationsError: false, formedError: false })).toBe(
      '',
    )
  })

  it('surfaces cluster, invitation, and banner failures', () => {
    expect(homeListError({ clustersError: true, invitationsError: false, formedError: false })).toBe(
      'Couldn’t load your clusters.',
    )
    expect(homeListError({ clustersError: false, invitationsError: true, formedError: false })).toBe(
      'Couldn’t load your invitations.',
    )
    expect(homeListError({ clustersError: false, invitationsError: false, formedError: true })).toBe(
      'Couldn’t load your latest updates.',
    )
  })
})

describe('isProfileSetUp', () => {
  const full = { avatar_url: 'u1/avatar.jpg', bio: 'Hi there', current_status: 'Reading' }

  it('is set up once a photo, bio and status are all filled in', () => {
    expect(isProfileSetUp(full)).toBe(true)
  })

  it('is not set up while any of the three is missing or blank', () => {
    expect(isProfileSetUp({ ...full, avatar_url: null })).toBe(false)
    expect(isProfileSetUp({ ...full, bio: '   ' })).toBe(false)
    expect(isProfileSetUp({ ...full, current_status: '' })).toBe(false)
    expect(isProfileSetUp(null)).toBe(false)
  })
})

describe('getStartedStepStates', () => {
  it('makes the first unfinished step the next one', () => {
    expect(getStartedStepStates([false, false])).toEqual(['next', 'upcoming'])
    expect(getStartedStepStates([true, false, false])).toEqual(['done', 'next', 'upcoming'])
  })

  it('skips finished steps wherever they are', () => {
    expect(getStartedStepStates([false, true, false])).toEqual(['next', 'done', 'upcoming'])
  })

  it('has no next step once everything is done', () => {
    expect(getStartedStepStates([true, true])).toEqual(['done', 'done'])
  })
})
