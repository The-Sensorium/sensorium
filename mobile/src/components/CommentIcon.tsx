import Svg, { Path } from 'react-native-svg'

/** `bold` matches the weight of Phosphor's bold icons, such as the heart beside it on a post. */
export function CommentIcon({ size, color, bold = false }: { size: number; color: string; bold?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 4h10a4 4 0 0 1 4 4v5.4a4 4 0 0 1-4 4h-2.2l-2.1 2.5a.9.9 0 0 1-1.4 0L9.2 17.4H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"
        stroke={color}
        strokeWidth={bold ? 2 : 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}
