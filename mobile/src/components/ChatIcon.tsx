import Svg, { Path } from 'react-native-svg'

/** Two bubbles for cluster chat, where a post comment has one. */
export function ChatIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10.5 8.6h7.7a3 3 0 0 1 3 3v8.3a.8.8 0 0 1-1.3.62L17.8 18.8h-7.3a3 3 0 0 1-3-3v-4.2a3 3 0 0 1 3-3zM15.6 5.95V5.8a3 3 0 0 0-3-3H5.8a3 3 0 0 0-3 3v7.9a.8.8 0 0 0 1.3.62l.75-.6"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}
