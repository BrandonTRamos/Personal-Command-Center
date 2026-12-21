import { useLayoutEffect, useRef } from 'react'
import { placeInColumns } from './noteColumns'

const GAP = 14 // matches the column gap in .notes-desktop .note-list

// Positions the list's cards in two columns. The cards stay in list order in the page, so Tab and screen readers do too.
export function useNoteColumns(enabled: boolean, items: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = ref.current
    if (!enabled || !list) return
    const cards = [...list.querySelectorAll('article')]
    const place = () => {
      const placed = placeInColumns(
        cards.map((card) => card.offsetHeight),
        GAP,
      )
      cards.forEach((card, i) => {
        card.dataset.column = String(placed.cards[i].column)
        card.style.top = `${placed.cards[i].top}px`
      })
      list.style.height = `${placed.height}px`
    }
    place()
    // A new answer, a font loading or a narrower window changes a card's height.
    const observer = new ResizeObserver(place)
    for (const card of cards) observer.observe(card)
    return () => {
      observer.disconnect()
      list.style.height = ''
      for (const card of cards) {
        card.style.top = ''
        delete card.dataset.column
      }
    }
  }, [enabled, items])
  return ref
}
