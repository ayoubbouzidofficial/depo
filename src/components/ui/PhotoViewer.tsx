import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Avatar } from './Avatar'

interface ViewerProps {
  url: string | null
  /** Where the avatar was on screen, so the photo grows out of it and shrinks back into it. */
  origin: DOMRect | null
  onClose: () => void
  alt?: string
}

const MAX = 4

/** Full-screen photo: pinch / double-tap to zoom, drag to pan, swipe down or X to close. */
export function PhotoViewer({ url, origin, onClose, alt = '' }: ViewerProps) {
  const { t } = useTranslation()
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 })
  const [dragY, setDragY] = useState(0)
  const [animating, setAnimating] = useState(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ dist: number; scale: number; startY: number; last: { x: number; y: number } } | null>(null)
  const lastTap = useRef(0)
  const open = !!url

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  function reset() {
    setView({ scale: 1, x: 0, y: 0 })
    setDragY(0)
  }

  // Start the photo at the avatar's position/size, then grow to the centre
  const size = Math.min(window.innerWidth, window.innerHeight) * 0.9
  const from = origin
    ? {
        x: origin.left + origin.width / 2 - window.innerWidth / 2,
        y: origin.top + origin.height / 2 - window.innerHeight / 2,
        scale: origin.width / size,
        borderRadius: size / 2,
        opacity: 1,
      }
    : { x: 0, y: 0, scale: 0.85, borderRadius: 24, opacity: 0 }

  function onPointerDown(e: React.PointerEvent) {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...pointers.current.values()]
    if (pts.length === 2) {
      gesture.current = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), scale: view.scale, startY: 0, last: { x: e.clientX, y: e.clientY } }
    } else {
      gesture.current = { dist: 0, scale: view.scale, startY: e.clientY, last: { x: e.clientX, y: e.clientY } }
      // Double-tap: zoom in / out
      const now = Date.now()
      if (now - lastTap.current < 280) {
        if (view.scale > 1) reset()
        else {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
          const s = 2.5
          setView({ scale: s, x: (r.left + r.width / 2 - e.clientX) * (s - 1), y: (r.top + r.height / 2 - e.clientY) * (s - 1) })
        }
        setAnimating(true)
        lastTap.current = 0
      } else lastTap.current = now
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    setAnimating(false)
    const pts = [...pointers.current.values()]
    const g = gesture.current
    if (pts.length >= 2 && g.dist > 0) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      setView((v) => ({ ...v, scale: Math.min(MAX, Math.max(1, (g.scale * d) / g.dist)) }))
      return
    }
    const dx = e.clientX - g.last.x
    const dy = e.clientY - g.last.y
    g.last = { x: e.clientX, y: e.clientY }
    if (view.scale > 1) setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
    else setDragY(Math.max(0, e.clientY - g.startY)) // swipe down to close
  }

  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size > 0) return
    setAnimating(true)
    if (view.scale <= 1.02) {
      if (dragY > 120) {
        onClose()
        return
      }
      reset()
    }
    gesture.current = null
  }

  const fade = 1 - Math.min(dragY / 400, 0.7)

  return createPortal(
    <AnimatePresence onExitComplete={reset}>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center" role="dialog" aria-modal="true" aria-label={alt}>
          <m.div
            className="absolute inset-0 bg-black/75 backdrop-blur-2xl"
            initial={{ opacity: 0 }}
            animate={{ opacity: fade }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={onClose}
          />
          <m.div
            className="relative touch-none overflow-hidden select-none"
            style={{ width: size, height: size }}
            initial={from}
            animate={{ x: 0, y: dragY, scale: 1 - Math.min(dragY / 1200, 0.25), borderRadius: view.scale > 1 ? 0 : 20, opacity: 1 }}
            exit={from}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <img
              src={url}
              alt={alt}
              draggable={false}
              className="size-full object-cover"
              style={{
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
                transition: animating ? 'transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)' : 'none',
              }}
            />
          </m.div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="press absolute end-4 top-[max(1rem,env(safe-area-inset-top))] flex size-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md"
          >
            <X size={22} />
          </button>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/** An avatar that opens the full-screen viewer when tapped (only if there is a photo). */
export function ViewableAvatar({ url, name, size, className }: { url?: string | null; name?: string; size?: number; className?: string }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLButtonElement>(null)
  const [origin, setOrigin] = useState<DOMRect | null>(null)
  const [open, setOpen] = useState(false)
  if (!url) return <Avatar url={url} name={name} size={size} className={className} />
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={t('photo.view')}
        onClick={() => {
          setOrigin(ref.current?.getBoundingClientRect() ?? null)
          setOpen(true)
        }}
        className="press shrink-0 rounded-full"
      >
        <Avatar url={url} name={name} size={size} className={className} />
      </button>
      <PhotoViewer url={open ? url : null} origin={origin} alt={name} onClose={() => setOpen(false)} />
    </>
  )
}
