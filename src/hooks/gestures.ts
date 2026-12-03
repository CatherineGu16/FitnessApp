import { useRef, type TouchEvent } from 'react'

/** Minimum sideways travel (px) for a swipe, and the edge zone left to the OS's back/forward swipes. */
const MIN_DISTANCE = 60
const EDGE = 24

/**
 * Recognise a deliberate horizontal swipe: at least MIN_DISTANCE sideways and clearly more sideways
 * than vertical, so scrolling a list never triggers it. Touches that start at the screen's edges are
 * left to iOS (back / forward). `left` means the finger moved left (towards the next item).
 */
export function useHorizontalSwipe(onSwipe: (direction: 'left' | 'right') => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0]
      const atEdge = t.clientX < EDGE || t.clientX > window.innerWidth - EDGE
      start.current = e.touches.length === 1 && !atEdge ? { x: t.clientX, y: t.clientY } : null
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = start.current
      start.current = null
      if (!s) return
      const t = e.changedTouches[0]
      const dx = t.clientX - s.x
      const dy = t.clientY - s.y
      if (Math.abs(dx) >= MIN_DISTANCE && Math.abs(dx) > 2 * Math.abs(dy)) onSwipe(dx < 0 ? 'left' : 'right')
    },
    onTouchCancel: () => {
      start.current = null
    },
  }
}
