import { useState } from 'react'
import { View } from 'react-native'
import { normalizePeaks } from '../../lib/audio-waveform'

const BAR_WIDTH = 3
const BAR_GAP = 2
const MIN_HEIGHT = 4
const MAX_HEIGHT = 24

/**
 * Level bars, as many as fit the measured width. While recording (no
 * `progress`) they show the newest levels one to one; otherwise the whole
 * recording is squeezed into the width and filled up to `progress` (0..1).
 */
export function VoiceWaveform({
  levels,
  progress,
  color,
  restColor,
}: {
  levels: number[]
  progress?: number
  color: string
  restColor: string
}) {
  const [width, setWidth] = useState(0)
  const count = Math.floor((width + BAR_GAP) / (BAR_WIDTH + BAR_GAP))
  const live = progress === undefined
  const bars = count <= 0 ? [] : live ? levels.slice(-count) : normalizePeaks(levels, count)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flex: 1, minWidth: 0, height: MAX_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: BAR_GAP, overflow: 'hidden' }}
    >
      {bars.map((level, i) => (
        <View
          key={i}
          style={{
            width: BAR_WIDTH,
            height: MIN_HEIGHT + level * (MAX_HEIGHT - MIN_HEIGHT),
            borderRadius: BAR_WIDTH / 2,
            backgroundColor: live || i / bars.length < progress ? color : restColor,
          }}
        />
      ))}
    </View>
  )
}
