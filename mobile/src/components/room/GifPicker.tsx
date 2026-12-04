import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
// Gesture-handler scroller, not the core one: the picker can nest inside
// other vertical scrollers, where a stock nested scroller loses every gesture
// to its parent. Deliberately a plain
// ScrollView, not a FlatList — React Native flags same-orientation nested
// VirtualizedLists with a LogBox warning and breaks their windowing. The
// grid is small (a page of KLIPY thumbs), so virtualization buys nothing.
// The app root is already wrapped in GestureHandlerRootView.
import { ScrollView } from 'react-native-gesture-handler'
import {
  useSearchGifs,
  useTrendingGifs,
  gifSearchEnabled,
  type Gif,
} from '../../features/gifs'
import { radii } from '../../lib/theme-tokens'
import { useDebouncedValue } from '../../lib/use-debounced-value'
import { useTheme } from '../../lib/use-theme'
import { Field } from '../ui'

// Approximate chrome around the grid: search field + attribution footer +
// container padding. Errs high so the footer never clips under the cap.
const PICKER_CHROME = 120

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
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query, 300)
  const search = useSearchGifs(debouncedQuery)
  const trending = useTrendingGifs(true)
  const trimmed = debouncedQuery.trim()
  const gifs = (trimmed ? search.data : trending.data)?.slice(0, 24)
  const loading = trimmed ? search.isPending : trending.isPending
  const error = trimmed ? search.error : trending.error

  return (
    <View
      style={{
        backgroundColor: t.surfaceLowest,
        borderRadius: radii.xl,
        padding: 8,
        // Grows with an explicit grid so search field + grid + footer all
        // fit. Without clipping, grid rows taller than the cap paint over the
        // content below.
        ...(fill ? { flex: 1 } : { maxHeight: gridHeight ? gridHeight + PICKER_CHROME : 320 }),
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
            contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}
          >
            {gifs.map((item) => (
              <Pressable
                key={String(item.id)}
                accessibilityLabel={`Send ${item.title || 'GIF'}`}
                accessibilityRole="button"
                accessibilityState={{ disabled: pending }}
                disabled={pending}
                onPress={() => onSelect(item)}
                style={{ width: '33.3333%', aspectRatio: 16 / 9, padding: 3, opacity: pending ? 0.7 : 1 }}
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
          </ScrollView>
          <Text style={{ padding: 4, textAlign: 'center', fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }}>
            Powered by KLIPY
          </Text>
        </>
      )}
    </View>
  )
}
