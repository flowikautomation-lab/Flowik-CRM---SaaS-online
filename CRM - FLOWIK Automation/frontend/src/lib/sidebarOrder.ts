export const SIDEBAR_HOLD_MS = 3000

export type SidebarOrderMap = Record<string, string[]>

export function applySidebarOrder<T extends { slug: string }>(
  groupTitle: string,
  items: T[],
  customOrder: SidebarOrderMap
): T[] {
  const orderedSlugs = customOrder[groupTitle]
  if (!Array.isArray(orderedSlugs) || orderedSlugs.length === 0) {
    return items
  }
  const bySlug = new Map(items.map((item) => [item.slug, item]))
  const result: T[] = []
  const placed = new Set<string>()

  for (const slug of orderedSlugs) {
    const match = bySlug.get(slug)
    if (match && !placed.has(slug)) {
      result.push(match)
      placed.add(slug)
    }
  }

  for (const item of items) {
    if (!placed.has(item.slug)) {
      result.push(item)
    }
  }

  return result
}

export function reorderSlugs(
  slugs: string[],
  fromSlug: string,
  toSlug: string
): string[] {
  if (fromSlug === toSlug) return slugs
  const fromIdx = slugs.indexOf(fromSlug)
  const toIdx = slugs.indexOf(toSlug)
  if (fromIdx === -1 || toIdx === -1) return slugs
  const next = [...slugs]
  const [moved] = next.splice(fromIdx, 1)
  next.splice(toIdx, 0, moved)
  return next
}
