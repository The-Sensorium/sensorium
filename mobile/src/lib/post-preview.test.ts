import { describe, expect, it } from 'vitest'
import { splitPostPreview } from './post-preview'

describe('splitPostPreview', () => {
  it('returns null when the text fits', () => {
    expect(splitPostPreview(['a ', 'b ', 'c'], 5)).toBeNull()
    expect(splitPostPreview(['1', '2', '3', '4', '5'], 5)).toBeNull()
  })

  it('keeps wrapped lines in the head and ends the last shown line with an ellipsis', () => {
    expect(splitPostPreview(['one ', 'two ', 'three ', 'four ', 'five ', 'six'], 5)).toEqual({
      head: 'one two three four ',
      last: 'five…',
    })
  })

  it('drops only the newline the last line block implies', () => {
    expect(splitPostPreview(['a\n', '\n', 'b\n', 'c\n', 'd\n', 'e'], 5)).toEqual({
      head: 'a\n\nb\nc',
      last: 'd…',
    })
  })

  it('handles a blank last shown line', () => {
    expect(splitPostPreview(['a\n', 'b\n', 'c\n', 'd\n', '\n', 'e'], 5)).toEqual({
      head: 'a\nb\nc\nd',
      last: '…',
    })
  })
})
