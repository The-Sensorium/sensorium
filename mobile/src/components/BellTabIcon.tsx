import Svg, { Path } from 'react-native-svg'

// Phosphor's regular bell outline (256 grid). The selected tab fills only the
// clapper instead of the whole bell, so the bell body stays an outline.
const BELL_OUTLINE =
  'M221.8 175.94c-5.55-9.56-13.8-36.61-13.8-71.94a80 80 0 1 0-160 0c0 35.34-8.26 62.38-13.81 71.94A16 16 0 0 0 48 200h40.81a40 40 0 0 0 78.38 0H208a16 16 0 0 0 13.8-24.06M128 216a24 24 0 0 1-22.62-16h45.24A24 24 0 0 1 128 216m-80-32c7.7-13.24 16-43.92 16-80a64 64 0 1 1 128 0c0 36.05 8.28 66.73 16 80Z'
const CLAPPER = 'M128 216a24 24 0 0 1-22.62-16h45.24A24 24 0 0 1 128 216Z'

export function BellTabIcon({ size, color, focused }: { size: number; color: string; focused: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" fill={color}>
      <Path d={BELL_OUTLINE} />
      {focused ? <Path d={CLAPPER} /> : null}
    </Svg>
  )
}
