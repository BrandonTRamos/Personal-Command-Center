/** iPhone, iPad or iPod (iPadOS reports itself as a Mac, so a touch screen gives it away). */
export const isAppleMobile = (): boolean =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
