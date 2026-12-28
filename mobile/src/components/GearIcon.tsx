import Svg, { Circle, Path } from 'react-native-svg'

const GEAR =
  'M8.6 6.1Q9.57 5.54 9.66 4.25L9.67 4.17Q9.77 2.87 11.07 2.87L12.93 2.87Q14.23 2.87 14.33 4.17L14.34 4.25Q14.43 5.54 15.4 6.1Q16.38 6.67 17.55 6.1L17.62 6.07Q18.79 5.5 19.44 6.63L20.37 8.24Q21.02 9.37 19.95 10.1L19.88 10.15Q18.81 10.88 18.81 12Q18.81 13.12 19.88 13.85L19.95 13.9Q21.02 14.63 20.37 15.76L19.44 17.37Q18.79 18.5 17.62 17.93L17.55 17.9Q16.38 17.33 15.4 17.9Q14.43 18.46 14.34 19.75L14.33 19.83Q14.23 21.13 12.93 21.13L11.07 21.13Q9.77 21.13 9.67 19.83L9.66 19.75Q9.57 18.46 8.6 17.9Q7.62 17.33 6.45 17.9L6.38 17.93Q5.21 18.5 4.56 17.37L3.63 15.76Q2.98 14.63 4.05 13.9L4.12 13.85Q5.19 13.12 5.19 12Q5.19 10.88 4.12 10.15L4.05 10.1Q2.98 9.37 3.63 8.24L4.56 6.63Q5.21 5.5 6.38 6.07L6.45 6.1Q7.62 6.67 8.6 6.1z'
const HOLE = 'M9.1 12a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0-5.8 0z'

export function GearIcon({ size, color, filled = false }: { size: number; color: string; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={GEAR} stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      {filled ? (
        <Path d={GEAR + HOLE} fill={color} fillRule="evenodd" />
      ) : (
        <Circle cx={12} cy={12} r={2.8} stroke={color} strokeWidth={1.7} />
      )}
    </Svg>
  )
}
