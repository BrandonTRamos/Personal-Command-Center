export const tabTiming = { duration: 240, easing: 'cubic-bezier(.32,.72,0,1)' }
const sectionTiming = { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }

export function tabEntrance(from: number, requested: number, selected: number, main: boolean) {
  if (from < 0 || requested < 0 || requested !== selected || from === selected) return null
  return {
    travel: Math.sign(selected - from) * (main ? 26 : 14),
    timing: main ? tabTiming : sectionTiming,
  }
}
