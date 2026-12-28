import Svg, { Path } from 'react-native-svg'

export function PencilIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6.34 13.7 15.46 4.58a2.3 2.3 0 0 1 3.25 0l.71.71a2.3 2.3 0 0 1 0 3.25l-9.12 9.12-4.31 1.63a1 1 0 0 1-1.27-1.27zM13.77 6.27l3.96 3.96"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}
