/** Local artwork from the approved Radar library. No category claim for a retired or missing category. */
export function BriefingCover({ category }: { category?: string }) {
  const art = illustration(category)
  if (!art) return null
  return (
    <svg className="bf-cover" aria-hidden="true" viewBox="0 0 88 76" style={{ background: art.background }}>
      {art.shapes}
    </svg>
  )
}

function illustration(category?: string) {
  switch (category) {
    case 'news':
      return {
        background: '#d4e7fa',
        shapes: (
          <>
            <g fill="none" stroke="#3d6a9f" strokeWidth="1.7" transform="rotate(-25,46,43)">
              <circle cx="44" cy="44" r="32" />
              <ellipse cx="44" cy="44" rx="17" ry="32" />
              <path d="M12 44h64M44 12v64M16 28q26 10 56 0M16 60q26-10 56 0" />
            </g>
            <circle cx="77" cy="11" r="10" fill="#ef775b" />
          </>
        ),
      }
    case 'film':
      return {
        background: '#ffc478',
        shapes: (
          <>
            <circle cx="52" cy="43" r="32" fill="#313544" />
            {[0, 72, 144, 216, 288].map((angle) => (
              <circle key={angle} cx="52" cy="23" r="8" transform={`rotate(${angle} 52 43)`} fill="#ffc478" />
            ))}
            <circle cx="52" cy="43" r="4" fill="#ffce93" />
            <path d="M0 73H88" stroke="#313544" strokeWidth="4" />
          </>
        ),
      }
    case 'personal':
      return {
        background: '#cde9db',
        shapes: (
          <>
            <path d="M0 66L20 57L30 60L50 30L62 46L88 9" fill="none" stroke="#256b58" strokeWidth="6" />
            <circle cx="50" cy="30" r="9" fill="#256b58" />
          </>
        ),
      }
    case 'social':
      return {
        background: '#e4dafa',
        shapes: (
          <>
            <path d="M50 27h14a15 15 0 0 1 15 15v20l-10-5H50a15 15 0 1 1 0-30" fill="#9784cf" />
            <path d="M27 12h16a18 18 0 1 1 0 36H25L10 57V30a18 18 0 0 1 17-18" fill="#483774" />
            <path d="M25 30h.1m10 0h.1m10 0h.1" stroke="#ece5ff" strokeWidth="5" strokeLinecap="round" />
          </>
        ),
      }
    default:
      return undefined
  }
}
