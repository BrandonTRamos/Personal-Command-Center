import { useCallback } from 'react'
import { placeInColumns } from './noteColumns'

const GAP = 14 // matches the column gap in .notes-desktop .note-list

// A ref for the list that positions its cards in two columns. The cards stay in list order in the page, so Tab and
// screen readers do too.
export function useNoteColumns(enabled: boolean) {
  return useCallback(
    (list: HTMLDivElement | null) => {
      if (!enabled || !list) return
      const cards = () => [...list.querySelectorAll('article')]
      const place = () => {
        const all = cards()
        const placed = placeInColumns(
          all.map((card) => card.offsetHeight),
          GAP,
        )
        all.forEach((card, i) => {
          card.dataset.column = String(placed.cards[i].column)
          card.style.top = `${placed.cards[i].top}px`
        })
        list.style.height = `${placed.height}px`
      }
      // A new answer, a font loading or a narrower window changes a card's height.
      const resized = new ResizeObserver(place)
      const start = () => {
        resized.disconnect()
        for (const card of cards()) resized.observe(card)
        place()
      }
      // Notes added, removed or filtered. Runs before the next paint.
      const changed = new MutationObserver(start)
      changed.observe(list, { childList: true, subtree: true })
      start()
      return () => {
        changed.disconnect()
        resized.disconnect()
        list.style.height = ''
        for (const card of cards()) {
          card.style.top = ''
          delete card.dataset.column
        }
      }
    },
    [enabled],
  )
}
