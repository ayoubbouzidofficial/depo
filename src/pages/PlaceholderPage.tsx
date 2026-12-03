import { Card } from '../components/ui/Card'

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <Card>
        <p className="text-sm text-muted">Coming in a later phase.</p>
      </Card>
    </div>
  )
}
