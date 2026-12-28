/** The largest unit only, for a small label: "2 days left". */
export function compactLabelFor(deadline: string, now: number): { text: string; expired: boolean } {
  const minutes = Math.ceil((new Date(deadline).getTime() - now) / 60_000)
  if (minutes <= 0) return { text: 'Expired', expired: true }
  const [count, unit] =
    minutes >= 1440 ? [Math.floor(minutes / 1440), 'day'] : minutes >= 60 ? [Math.floor(minutes / 60), 'hour'] : [minutes, 'minute']
  return { text: `${count} ${unit}${count === 1 ? '' : 's'} left`, expired: false }
}
