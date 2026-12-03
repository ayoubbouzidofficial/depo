import { LoaderCircle } from 'lucide-react'

export function FullScreenSpinner() {
  return (
    <div className="flex h-full items-center justify-center text-accent">
      <LoaderCircle size={28} className="animate-spin" />
    </div>
  )
}
