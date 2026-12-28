import type { ReactNode } from 'react'
import Svg, { Path } from 'react-native-svg'

type TabIconProps = { size: number; color: string; filled?: boolean }

function TabSvg({ size, color, children }: { size: number; color: string; children: ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  )
}

const HOUSE = 'M4 10.9a3 3 0 0 1 1.1-2.3l5-4.1a3 3 0 0 1 3.8 0l5 4.1A3 3 0 0 1 20 10.9v6.4a3 3 0 0 1-3 3'

export function HomeTabIcon({ size, color, filled = false }: TabIconProps) {
  return (
    <TabSvg size={size} color={color}>
      {filled ? (
        <Path d={`${HOUSE}h-1.7v-3.4a2.8 2.8 0 0 0-5.6 0v3.4H7a3 3 0 0 1-3-3z`} fill={color} />
      ) : (
        <Path d={`${HOUSE}H7a3 3 0 0 1-3-3zM9.5 20.1v-3.5a2.5 2.5 0 0 1 5 0v3.5`} />
      )}
    </TabSvg>
  )
}

const PAGE = 'M7.4 3.8h9.2a4 4 0 0 1 4 4v8.4a4 4 0 0 1-4 4H7.4a4 4 0 0 1-4-4V7.8a4 4 0 0 1 4-4z'
const PAGE_LINES = 'M7.9 8.9h8.2M7.9 12.3h8.2M7.9 15.7h4.4'
// The same lines as closed shapes, so the filled page can cut them out.
const PAGE_LINE_HOLES =
  'M7.9 8.05h8.2a.85.85 0 0 1 0 1.7H7.9a.85.85 0 0 1 0-1.7zM7.9 11.45h8.2a.85.85 0 0 1 0 1.7H7.9a.85.85 0 0 1 0-1.7zM7.9 14.85h4.4a.85.85 0 0 1 0 1.7H7.9a.85.85 0 0 1 0-1.7z'

export function PostsTabIcon({ size, color, filled = false }: TabIconProps) {
  return (
    <TabSvg size={size} color={color}>
      <Path d={filled ? PAGE : PAGE + PAGE_LINES} />
      {filled ? <Path d={PAGE + PAGE_LINE_HOLES} fill={color} fillRule="evenodd" stroke="none" /> : null}
    </TabSvg>
  )
}
