/** How a row is named in messages ("Couldn't delete “…”"): its name trimmed, cut to 40 characters. */
export function messageLabel(name: string): string {
  const text = name.trim()
  return text.length > 40 ? `${text.slice(0, 39)}…` : text
}
