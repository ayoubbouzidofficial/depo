import {
  Car,
  Clapperboard,
  HeartPulse,
  House,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Utensils,
  type LucideIcon,
} from 'lucide-react'

export const categories = [
  'food',
  'groceries',
  'transport',
  'housing',
  'bills',
  'shopping',
  'entertainment',
  'travel',
  'health',
  'other',
] as const

export type Category = (typeof categories)[number]

export const categoryIcon: Record<Category, LucideIcon> = {
  food: Utensils,
  groceries: ShoppingCart,
  transport: Car,
  housing: House,
  bills: Receipt,
  shopping: ShoppingBag,
  entertainment: Clapperboard,
  travel: Plane,
  health: HeartPulse,
  other: Tag,
}
