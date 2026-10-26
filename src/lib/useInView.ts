import { useEffect, useRef, useState } from 'react'

/** A ref to attach, and whether that element is on screen (scrolled into view). True until first measured. */
export function useInView<T extends Element>() {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, inView] as const
}
