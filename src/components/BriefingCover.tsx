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
        background: 'var(--cover-news-bg)',
        shapes: (
          <>
            <g fill="none" stroke="var(--cover-news-globe)" strokeWidth="1.7" transform="rotate(-25,46,43)">
              <circle cx="44" cy="44" r="32" />
              <ellipse cx="44" cy="44" rx="17" ry="32" />
              <path d="M12 44h64M44 12v64M16 28q26 10 56 0M16 60q26-10 56 0" />
            </g>
            <circle cx="77" cy="11" r="10" fill="var(--cover-news-dot)" />
          </>
        ),
      }
    case 'film':
      return {
        background: 'var(--cover-film-bg)',
        shapes: (
          <>
            <circle cx="52" cy="43" r="32" fill="var(--cover-film-reel)" />
            {[0, 72, 144, 216, 288].map((angle) => (
              <circle
                key={angle}
                cx="52"
                cy="23"
                r="8"
                transform={`rotate(${angle} 52 43)`}
                fill="var(--cover-film-bg)"
              />
            ))}
            <circle cx="52" cy="43" r="4" fill="var(--cover-film-hub)" />
            <path d="M0 73H88" stroke="var(--cover-film-reel)" strokeWidth="4" />
          </>
        ),
      }
    case 'personal':
      return {
        background: 'var(--cover-personal-bg)',
        shapes: (
          <>
            <path
              d="M0 66L20 57L30 60L50 30L62 46L88 9"
              fill="none"
              stroke="var(--cover-personal-line)"
              strokeWidth="6"
            />
            <circle cx="50" cy="30" r="9" fill="var(--cover-personal-line)" />
          </>
        ),
      }
    case 'social':
      return {
        background: 'var(--cover-social-bg)',
        shapes: (
          <>
            <path d="M50 27h14a15 15 0 0 1 15 15v20l-10-5H50a15 15 0 1 1 0-30" fill="var(--cover-social-back)" />
            <path d="M27 12h16a18 18 0 1 1 0 36H25L10 57V30a18 18 0 0 1 17-18" fill="var(--cover-social-front)" />
            <path
              d="M25 30h.1m10 0h.1m10 0h.1"
              stroke="var(--cover-social-dots)"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </>
        ),
      }
    default:
      return undefined
  }
}
