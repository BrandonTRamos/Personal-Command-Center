import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { tabEntrance, tabTiming } from './tabMotion'

const active = ':scope > button:is([aria-current="page"], [aria-pressed="true"])'

// Borrow the selected button's appearance only during travel. At rest the button
// paints itself, including on resize, theme changes and non-navigation visits.
function glide(group: HTMLElement, from: HTMLElement, to: HTMLElement) {
  const pill = document.createElement('span')
  pill.setAttribute('aria-hidden', 'true')
  pill.className = 'moving-selection'
  const { backgroundClip, backgroundColor, borderRadius, borderWidth, boxShadow } = getComputedStyle(to)
  Object.assign(pill.style, { backgroundClip, backgroundColor, borderRadius, borderWidth, boxShadow })
  group.append(pill)
  group.dataset.gliding = ''
  const bounds = (button: HTMLElement) => ({
    transform: `translate(${button.offsetLeft}px, ${button.offsetTop}px)`,
    width: `${button.offsetWidth}px`,
    height: `${button.offsetHeight}px`,
  })
  const animation = pill.animate([bounds(from), bounds(to)], tabTiming)
  const remove = () => {
    animation.cancel()
    pill.remove()
    delete group.dataset.gliding
  }
  return { animation, remove }
}

type Intent = { group: HTMLElement; from: HTMLElement; to: HTMLElement }

export function useTabMotion(selection: string, main = false) {
  const content = useRef<HTMLDivElement>(null)
  const intent = useRef<Intent | null>(null)

  // Capture before the existing button handler runs, including native keyboard clicks.
  function onClickCapture(event: MouseEvent<HTMLElement>) {
    const group = event.currentTarget
    const from = group.querySelector<HTMLElement>(active)
    const to = event.target instanceof Element && event.target.closest('button')
    intent.current = from && to && to.parentElement === group && from !== to ? { group, from, to } : null
  }

  useLayoutEffect(() => {
    const request = intent.current
    intent.current = null
    const target = content.current
    if (!request || !target?.animate) return
    const { group, from, to } = request
    const buttons = Array.from(group.children)
    const selected = group.querySelector(active)
    const entrance = tabEntrance(
      buttons.indexOf(from),
      buttons.indexOf(to),
      selected ? buttons.indexOf(selected) : -1,
      main,
    )
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
    if (!entrance || !motion.matches || !from.offsetWidth || !to.offsetWidth) return

    // The phone bar already has a persistent lens that follows taps and drags.
    const pill = group.querySelector('.tab-lens') ? null : glide(group, from, to)
    const controller = new AbortController()
    const { signal } = controller
    let page: Animation | undefined
    let pillDone = !pill
    const stop = () => {
      if (signal.aborted) return
      controller.abort()
      observer.disconnect()
      page?.cancel()
      delete target.dataset.entering
      pill?.remove()
    }
    const enter = () => {
      // A Suspense fallback isn't the destination. Keep the request only until
      // this page resolves, the selection changes or another interaction starts.
      if (target.querySelector('[role="dialog"], .brief-notice:not(:empty)')) return stop()
      if (page || target.querySelector('[data-tab-loading]')) return
      target.dataset.entering = ''
      page = target.animate(
        [
          { transform: `translateX(${entrance.travel}%)`, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        entrance.timing,
      )
      page.onfinish = () => {
        if (pillDone) stop()
      }
    }
    const observer = new MutationObserver(enter)
    if (pill)
      pill.animation.onfinish = () => {
        if (signal.aborted) return
        pillDone = true
        pill.remove()
        if (page?.playState === 'finished') stop()
      }
    window.addEventListener('resize', stop, { signal })
    motion.addEventListener('change', stop, { signal })
    document.addEventListener('pointerdown', stop, { capture: true, signal })
    document.addEventListener('keydown', stop, { capture: true, signal })
    observer.observe(target, { childList: true, subtree: true })
    enter()
    return stop
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- selection cancels the previous transition and starts the pending one even when the main element is reused
  }, [selection, main])

  return { content, onClickCapture }
}
