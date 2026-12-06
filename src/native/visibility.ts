/** Calls `listener` whenever the page returns to the foreground. No-op when `document` is absent (Node tests). */
export function onDocumentVisible(listener: () => void): () => void {
  if (typeof document === 'undefined') return () => {}
  const handle = () => {
    if (document.visibilityState === 'visible') listener()
  }
  document.addEventListener('visibilitychange', handle)
  return () => document.removeEventListener('visibilitychange', handle)
}
