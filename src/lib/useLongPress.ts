import { useRef } from 'react'

/**
 * Long-press (touch / pen / mouse hold ~450 ms) or right-click → onLongPress.
 * Cancels if the finger moves (so scrolling never triggers it).
 */
export function useLongPress(onLongPress: () => void, ms = 450) {
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)

  const cancel = () => {
    window.clearTimeout(timer.current)
    start.current = null
  }

  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = window.setTimeout(() => {
        fired.current = true
        navigator.vibrate?.(10)
        onLongPress()
      }, ms)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel()
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      cancel()
      onLongPress()
    },
    /** Use in onClick of a wrapping link to ignore the click that ends a long-press. */
    consumeClick: (e: React.MouseEvent) => {
      if (fired.current) {
        e.preventDefault()
        fired.current = false
      }
    },
  }
}
