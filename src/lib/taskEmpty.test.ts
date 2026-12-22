import { describe, expect, it } from 'vitest'
import { emptyTasksText } from './taskEmpty'

describe('emptyTasksText', () => {
  it('says each tab has nothing in it', () => {
    expect(emptyTasksText('upcoming', '', 0)).toBe('All clear. Nothing coming up.')
    expect(emptyTasksText('waiting', '', 0)).toMatch(/^Nothing waiting on anyone\./)
    expect(emptyTasksText('done', '', 0)).toBe('Nothing completed yet.')
  })

  it('says when Added by hides everything in the tab', () => {
    expect(emptyTasksText('upcoming', '', 3)).toBe('Added by is hiding all 3 upcoming tasks.')
    expect(emptyTasksText('waiting', '', 1)).toBe('Added by is hiding the 1 waiting task.')
    expect(emptyTasksText('done', '', 2)).toBe('Added by is hiding all 2 completed tasks.')
  })

  it('names the search, and says when Added by hides its matches', () => {
    expect(emptyTasksText('upcoming', ' fence ', 0)).toBe('No tasks match “fence”.')
    expect(emptyTasksText('waiting', 'fence', 0)).toBe('No waiting tasks match “fence”.')
    expect(emptyTasksText('done', 'fence', 0)).toBe('No completed tasks match “fence”.')
    expect(emptyTasksText('done', 'fence', 1)).toBe('Added by is hiding the 1 completed task that matches “fence”.')
    expect(emptyTasksText('upcoming', 'fence', 2)).toBe('Added by is hiding all 2 upcoming tasks that match “fence”.')
  })
})
