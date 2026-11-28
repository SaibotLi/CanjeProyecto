import type {MenuItem} from '../menu/types'

export const quickAmounts = [500, 1000, 2500, 5000, 10000] as const

/** Parses a draft decimal string into integer cents; returns 0n when blank or invalid. */
export function safeCents(value: string): bigint {
  const trimmed = value.trim()
  if (!/^[0-9]{1,12}([.,][0-9]{1,2})?$/.test(trimmed)) return 0n
  const [whole, fraction = ''] = trimmed.replace(',', '.').split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
}

/** Converts integer cents back to a clean editable ARS input string (drops .00 when whole). */
export function centsToInput(cents: bigint): string {
  if (cents <= 0n) return ''
  const whole = cents / 100n
  const rem = cents % 100n
  return rem === 0n ? whole.toString() : `${whole}.${rem.toString().padStart(2, '0')}`
}

/** Applies a delta in whole ARS (positive or negative) to the current draft amount, clamping at 0. */
export function applyAmountDelta(currentAmount: string, deltaArs: number): string {
  if (!Number.isFinite(deltaArs)) return currentAmount
  const deltaCents = BigInt(Math.round(deltaArs * 100))
  const next = safeCents(currentAmount) + deltaCents
  if (next <= 0n) return ''
  const maxCents = 99999999999999n
  return centsToInput(next > maxCents ? maxCents : next)
}

/** Dynamically ranks available menu items for quick bar buttons (featured first, then catalog order). */
export function pickQuickMenuItems(items: MenuItem[], limit = 8): MenuItem[] {
  return items
    .filter(item => item.isAvailable && Number.isFinite(item.price) && item.price > 0)
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.displayOrder - b.displayOrder || a.id.localeCompare(b.id))
    .slice(0, limit)
}
