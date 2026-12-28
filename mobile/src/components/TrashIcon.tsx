import Svg, { Path } from 'react-native-svg'

export function TrashIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.5 6.75h15M9 6.75V5.5a1.75 1.75 0 0 1 1.75-1.75h2.5A1.75 1.75 0 0 1 15 5.5v1.25M6.25 6.75l.8 11.2a2.5 2.5 0 0 0 2.5 2.3h4.9a2.5 2.5 0 0 0 2.5-2.3l.8-11.2"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}
