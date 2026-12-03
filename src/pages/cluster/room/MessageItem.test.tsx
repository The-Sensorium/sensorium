import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { MessageItem } from './MessageItem'
import type { Message, Reaction } from '../../../features/cluster'

vi.mock('../../../features/avatars', () => ({
  useAvatarUrl: () => ({ data: undefined }),
  useAvatarThumbUrl: () => ({ data: undefined }),
  useAvatarFullUrl: () => ({ data: undefined }),
  avatarThumbFor: (s: string | null | undefined) => s ?? null,
  avatarFullFor: (s: string | null | undefined) => s ?? null,
}))

vi.mock('../../../features/cluster', () => ({
  useChatImageUrl: () => ({ data: 'signed://img', isError: false }),
}))

const author = { id: 'a1', display_name: 'Alice Blue', avatar_url: null }

function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: 'm1',
    cluster_id: 'c1',
    author_id: 'a1',
    content: 'Hello world',
    created_at: '2026-01-01T12:00:00Z',
    deleted_at: null,
    edited_at: null,
    image_url: null,
    moderation_status: 'approved',
    reply_to_id: null,
    ...overrides,
  }
}

function setup(overrides: Partial<Parameters<typeof MessageItem>[0]> = {}) {
  const base = {
    message: makeMessage(),
    mine: false,
    author,
    reactions: [],
    myReactionKeys: new Set<string>(),
    members: [],
    clusterId: 'c1',
    showDay: false,
    isEditing: false,
    editDraft: '',
    editPending: false,
    menuOpen: false,
    pickerOpen: false,
    replyParent: undefined,
    onEditDraftChange: vi.fn(),
    onSaveEdit: vi.fn(),
    onCancelEdit: vi.fn(),
    onToggleMenu: vi.fn(),
    onTogglePicker: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onShowInfo: vi.fn(),
    onReply: vi.fn(),
    onToggleReaction: vi.fn(),
    onReport: vi.fn(),
  }
  const props = { ...base, ...overrides }
  const view = render(
    <MemoryRouter>
      <MessageItem {...props} />
    </MemoryRouter>,
  )
  return { props, ...view }
}

describe('MessageItem', () => {
  it('renders the author name and content', () => {
    setup()
    expect(screen.getByText('Alice Blue')).toBeInTheDocument()
    expect(screen.getByText('Hello world')).toBeInTheDocument()
  })

  it('links the avatar to the author profile', () => {
    setup()
    expect(screen.getByTitle('Alice Blue')).toHaveAttribute('href', '/profile/a1?cluster=c1')
  })

  it('shows a fallback avatar when the author is unknown', () => {
    setup({ author: undefined })
    expect(screen.getByTitle('Member')).toBeInTheDocument()
  })

  it('labels the current user message as You', () => {
    setup({ mine: true })
    expect(screen.getByText('You')).toBeInTheDocument()
  })

  it('uses the outgoing bubble tone for my messages and surface for others', () => {
    const mine = setup({ mine: true })
    expect(mine.container.querySelector('.bg-chat-outgoing')).not.toBeNull()
    const theirs = setup({ mine: false })
    expect(theirs.container.querySelector('.bg-chat-outgoing')).toBeNull()
  })

  it('groups reactions and shows a count', () => {
    const reactions: Reaction[] = [
      { message_id: 'm1', user_id: 'u1', emoji: '👍', created_at: '' },
      { message_id: 'm1', user_id: 'u2', emoji: '👍', created_at: '' },
    ]
    setup({ reactions })
    expect(screen.getByRole('button', { name: 'React 👍' })).toHaveTextContent('2')
  })

  it('marks reactions the user already made as pressed', () => {
    const reactions: Reaction[] = [
      { message_id: 'm1', user_id: 'me', emoji: '❤️', created_at: '' },
    ]
    setup({ reactions, myReactionKeys: new Set(['m1:❤️']) })
    expect(screen.getByRole('button', { name: 'React ❤️' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows edit and delete actions on my messages', () => {
    setup({ mine: true, menuOpen: true })
    expect(screen.getByRole('menuitem', { name: 'Info' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument()
  })

  it('shows only Report on other members messages', () => {
    setup({ mine: false, menuOpen: true })
    expect(screen.getByRole('menuitem', { name: 'Report' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Info' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('wires the report action on other members messages', async () => {
    const { props } = setup({ mine: false, menuOpen: true })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Report' }))
    expect(props.onReport).toHaveBeenCalledWith(props.message)
  })

  it('wires edit and delete actions', async () => {
    const { props } = setup({ mine: true, menuOpen: true })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(props.onEdit).toHaveBeenCalledWith(props.message)
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(props.onDelete).toHaveBeenCalledWith('m1')
  })

  it('wires the info action', async () => {
    const { props } = setup({ mine: true, menuOpen: true })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Info' }))
    expect(props.onShowInfo).toHaveBeenCalledWith(props.message)
  })

  it('shows the inline edit textarea when editing', async () => {
    const { props } = setup({ isEditing: true, editDraft: 'edited text' })
    const textarea = screen.getByLabelText('Edit message')
    expect(textarea).toHaveValue('edited text')
    await userEvent.click(screen.getByRole('button', { name: 'Save edit' }))
    expect(props.onSaveEdit).toHaveBeenCalled()
  })

  it('renders the edited marker', () => {
    setup({ message: makeMessage({ edited_at: '2026-01-01T13:00:00Z' }) })
    expect(screen.getByLabelText('edited')).toHaveTextContent('(edited)')
  })

  it('renders a GIF message without cropping the source image', () => {
    setup({ message: makeMessage({ content: 'gif:https://cdn.example/large.gif' }) })
    const img = screen.getByAltText('GIF')
    expect(img).toHaveAttribute('src', 'https://cdn.example/large.gif')
    expect(img.className).toContain('object-contain')
    expect(img.className).not.toContain('object-cover')
    expect(img.className).not.toContain('aspect-video')
  })

  it('shows a quoted preview of the message it replies to', () => {
    setup({
      message: makeMessage({ id: 'm2', reply_to_id: 'm1' }),
      replyParent: { authorName: 'Bob Green', preview: 'Original question' },
    })
    expect(screen.getByText('Bob Green')).toBeInTheDocument()
    expect(screen.getByText('Original question')).toBeInTheDocument()
  })

  it('wires the reply action', async () => {
    const { props } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Reply' }))
    expect(props.onReply).toHaveBeenCalledWith(props.message)
  })

  it('renders caption text alongside an image', () => {
    setup({ message: makeMessage({ content: 'look at this', image_url: 'c1/a.png' }) })
    expect(screen.getByRole('img', { name: 'Shared image' })).toBeInTheDocument()
    expect(screen.getByText('look at this')).toBeInTheDocument()
  })

  it('renders an image without caption when content is empty', () => {
    setup({ message: makeMessage({ content: null, image_url: 'c1/a.png' }) })
    expect(screen.getByRole('img', { name: 'Shared image' })).toBeInTheDocument()
  })

  it('copies a text message and closes the menu', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const { props } = setup({ menuOpen: true })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith('Hello world')
    expect(props.onToggleMenu).toHaveBeenCalled()
  })

  it('offers no Copy for media messages', () => {
    setup({ menuOpen: true, message: makeMessage({ content: null, image_url: 'c1/a.png' }) })
    expect(screen.queryByRole('menuitem', { name: 'Copy' })).not.toBeInTheDocument()
  })

})
