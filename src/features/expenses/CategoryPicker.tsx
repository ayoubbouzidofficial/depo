import { useTranslation } from 'react-i18next'
import { categories, categoryIcon, type Category } from './categories'

/** Grid of category buttons with icons (used by shared and personal expense forms). */
export function CategoryPicker({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  const { t } = useTranslation()
  return (
    <section>
      <h2 className="px-1 pb-2 text-[13px] font-medium text-muted">{t('expenses.category')}</h2>
      <div className="grid grid-cols-5 gap-2">
        {categories.map((c) => {
          const Icon = categoryIcon[c]
          const on = c === value
          return (
            <button
              key={c}
              type="button"
              onClick={() => onChange(c)}
              aria-pressed={on}
              className={`flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-[11px] leading-tight transition ${
                on ? 'border-accent bg-accent-soft text-accent-fg' : 'border-line bg-card text-muted hover:text-ink'
              }`}
            >
              <Icon size={20} />
              <span className="line-clamp-2 text-center">{t(`categories.${c}`)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
