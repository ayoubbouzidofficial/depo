import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft } from 'lucide-react'

/** Title bar for sub-pages, with a back arrow that flips direction in Arabic. */
export function PageHeader({ title, back = '/profile' }: { title: string; back?: string }) {
  const { t } = useTranslation()
  return (
    <header className="mb-5 flex items-center gap-2">
      <Link
        to={back}
        aria-label={t('common.back')}
        className="-ms-2 flex size-10 items-center justify-center rounded-full text-ink transition hover:bg-card"
      >
        <ChevronLeft size={24} className="rtl:rotate-180" />
      </Link>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
    </header>
  )
}
