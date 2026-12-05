import { useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native'
import { Image } from 'expo-image'
// Gesture-handler scroller, not the core one: the picker can nest inside
// other vertical scrollers, where a stock nested scroller loses every gesture
// to its parent. Deliberately a plain
// ScrollView, not a FlatList: React Native flags same-orientation nested
// VirtualizedLists with a LogBox warning and breaks their windowing. Every
// loaded tile stays mounted, so paging is capped (MAX_GIF_PAGES) to bound how
// many animated thumbs render at once.
// The app root is already wrapped in GestureHandlerRootView.
import { ScrollView } from 'react-native-gesture-handler'
import {
  useSearchGifs,
  useTrendingGifs,
  gifSearchEnabled,
  type Gif,
} from '../../features/gifs'
import { gifAspectRatio, splitIntoColumns } from '../../lib/gif-columns'
import { radii } from '../../lib/theme-tokens'
import { useDebouncedValue } from '../../lib/use-debounced-value'
import { useTheme } from '../../lib/use-theme'
import { Field } from '../ui'

// Approximate chrome around the grid: search field + attribution footer +
// container padding. Errs high so the footer never clips under the cap.
const PICKER_CHROME = 120
const GRID_COLUMNS = 2
// Default cap for hosts without a grid height (chat dock, comments): half the
// screen, so tall GIF tiles show more than a row at a time.
const DEFAULT_SCREEN_SHARE = 0.5
const DEFAULT_MIN_HEIGHT = 320
const LOAD_MORE_MIN_LOOKAHEAD = 200

export function GifPicker({
  pending,
  onSelect,
  gridHeight,
  fill,
}: {
  pending: boolean
  onSelect(gif: Gif): void
  /** Grow to fill a bounded parent (flex: 1) instead of capping the height.
   * For hosts that give the picker its own region, like the post composer. */
  fill?: boolean
  /** Explicit grid height. Needed where the picker lives inside another
   * vertical scroller:
   * a same-direction nested list is measured with unbounded height there,
   * so it expands to its full content instead of scrolling. Omit where the
   * picker already has a bounded window (chat dock). */
  gridHeight?: number
}) {
  const t = useTheme()
  const { height: windowHeight } = useWindowDimensions()
  const defaultMaxHeight = Math.max(DEFAULT_MIN_HEIGHT, Math.round(windowHeight * DEFAULT_SCREEN_SHARE))
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query, 300)
  const search = useSearchGifs(debouncedQuery)
  const trending = useTrendingGifs(true)
  const trimmed = debouncedQuery.trim()
  const active = trimmed ? search : trending
  const gifs = active.data
  const loading = active.isPending
  // A failed next page also sets `error`, but the loaded pages stay usable:
  // only a first-page failure replaces the grid.
  const error = gifs ? null : active.error
  const viewportHeight = useRef(0)
  const contentHeight = useRef(0)

  // Fetch the next KLIPY page once the visible bottom is within one viewport
  // of the end, or when the loaded GIFs do not fill the window yet.
  function maybeLoadMore(visibleBottom: number, contentHeight: number) {
    if (!active.hasNextPage || active.isFetchingNextPage || active.isFetchNextPageError) return
    if (contentHeight <= 0 || viewportHeight.current <= 0) return
    const lookahead = Math.max(viewportHeight.current, LOAD_MORE_MIN_LOOKAHEAD)
    if (contentHeight - visibleBottom <= lookahead) void active.fetchNextPage()
  }

  return (
    <View
      style={{
        backgroundColor: t.surfaceLowest,
        borderWidth: 1,
        borderColor: t.outlineVariant,
        borderRadius: radii.md,
        padding: 8,
        // Grows with an explicit grid so search field + grid + footer all
        // fit. Without clipping, grid rows taller than the cap paint over the
        // content below.
        ...(fill ? { flex: 1 } : { maxHeight: gridHeight ? gridHeight + PICKER_CHROME : defaultMaxHeight }),
        overflow: 'hidden',
      }}
    >
      <Field
        label="Search GIFs"
        value={query}
        onChangeText={setQuery}
        placeholder="Search KLIPY…"
        editable={gifSearchEnabled}
      />
      {!gifSearchEnabled ? (
        <Text style={{ padding: 12, textAlign: 'center', fontSize: 12, color: t.onSurfaceVariant }}>
          GIF search is not configured.
        </Text>
      ) : loading ? (
        <View style={{ padding: 24, alignItems: 'center' }}>
          <ActivityIndicator size="small" color={t.primary} />
        </View>
      ) : error ? (
        <Text style={{ padding: 12, textAlign: 'center', fontSize: 14, color: t.error }}>
          Could not load GIFs.
        </Text>
      ) : !gifs || gifs.length === 0 ? (
        <Text style={{ padding: 12, textAlign: 'center', fontSize: 14, color: t.onSurfaceVariant }}>
          {trimmed ? 'No GIFs found.' : 'No trending GIFs available.'}
        </Text>
      ) : (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            // Android only. Lets the grid scroll inside a scrolling host.
            // Needs gridHeight to bound the scroll window.
            nestedScrollEnabled
            style={fill ? { flex: 1 } : gridHeight ? { height: gridHeight } : undefined}
            scrollEventThrottle={100}
            onScroll={(e) => {
              const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent
              maybeLoadMore(contentOffset.y + layoutMeasurement.height, contentSize.height)
            }}
            onLayout={(e) => {
              viewportHeight.current = e.nativeEvent.layout.height
              maybeLoadMore(viewportHeight.current, contentHeight.current)
            }}
            onContentSizeChange={(_, height) => {
              contentHeight.current = height
              maybeLoadMore(viewportHeight.current, height)
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            {splitIntoColumns(gifs, GRID_COLUMNS).map((column, i) => (
              <View key={i} style={{ flex: 1 }}>
                {column.map((item) => (
                  <Pressable
                    key={String(item.id)}
                    accessibilityLabel={`Send ${item.title || 'GIF'}`}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: pending }}
                    disabled={pending}
                    onPress={() => onSelect(item)}
                    style={{ width: '100%', aspectRatio: gifAspectRatio(item), padding: 3, opacity: pending ? 0.7 : 1 }}
                  >
                    <Image
                      source={{ uri: item.thumb }}
                      accessibilityLabel={item.title || 'GIF'}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={200}
                      style={{ flex: 1, width: '100%', borderRadius: radii.md, backgroundColor: t.surfaceContainer }}
                    />
                  </Pressable>
                ))}
              </View>
            ))}
            </View>
            {active.isFetchingNextPage ? (
              <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={t.primary} accessibilityLabel="Loading more GIFs" />
              </View>
            ) : active.isFetchNextPageError ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Could not load more GIFs. Tap to retry."
                onPress={() => void active.fetchNextPage()}
                hitSlop={8}
                style={{ paddingVertical: 12, alignItems: 'center' }}
              >
                <Text style={{ fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }}>
                  Couldn't load more. <Text style={{ fontWeight: '600', color: t.primary }}>Tap to retry</Text>
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
          <Text style={{ padding: 4, textAlign: 'center', fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }}>
            Powered by KLIPY
          </Text>
        </>
      )}
    </View>
  )
}
