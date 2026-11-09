import { describe, expect, it } from 'vitest'
import { PAGE_SIZE, paged } from './pageSize'

describe('paged', () => {
  it('adds the page size to observeQuery options', () => {
    expect(paged()).toEqual({ limit: PAGE_SIZE })
    expect(paged({ filter: { date: { eq: '2026-11-09' } } })).toEqual({ filter: { date: { eq: '2026-11-09' } }, limit: 1000 })
  })
})
