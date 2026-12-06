import { createContext } from 'react'

/** Opens global search on the phone. Desktop doesn't provide it (search is in its sidebar), so `SearchButton` stays away there. */
export const SearchContext = createContext<(() => void) | null>(null)
