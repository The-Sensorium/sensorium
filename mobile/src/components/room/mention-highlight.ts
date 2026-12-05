import { parseMentions, type MentionMember } from '../../features/mentions'

/** True when the content mentions `userId` by name. `@everyone` does not count. */
export function mentionsUser(content: string | null | undefined, members: MentionMember[], userId: string | null): boolean {
  if (!content || !userId) return false
  return parseMentions(content, members).some((part) => part.type === 'mention' && part.id === userId)
}
