import { useContext } from 'react'
import { SearchContext } from '../lib/searchContext'
import { SearchIcon } from './Icons'

/** The round search button at the top right of each phone screen's header. */
export function SearchButton() {
  const open = useContext(SearchContext)
  if (!open) return null
  return (
    <button type="button" className="icon-btn outline" aria-label="Search" onClick={open}>
      <SearchIcon size={20} strokeWidth={1.8} />
    </button>
  )
}
