export function parsePageAndSectionTarget<T extends string>(
  rawTarget: string,
  validPages: readonly T[],
  fallbackPage: T
): { page: T; section?: string } {
  const trimmed = rawTarget.trim()
  const colonIdx = trimmed.indexOf(':')
  const rawPage = (colonIdx >= 0 ? trimmed.slice(0, colonIdx) : trimmed).trim() as T
  const rawSection = colonIdx >= 0 ? trimmed.slice(colonIdx + 1).trim() : undefined
  const page = validPages.includes(rawPage) ? rawPage : fallbackPage
  return { page, section: rawSection || undefined }
}

export function scrollToTargetSection(prefix: 'wm-section-' | 'ws-section-', section?: string) {
  if (!section || typeof document === 'undefined') return
  const fullId = section.startsWith(prefix) ? section : `${prefix}${section}`
  const tryScroll = (attemptsLeft: number) => {
    const el = document.getElementById(fullId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      const prevOutline = el.style.outline
      const prevOffset = el.style.outlineOffset
      el.style.outline = '2px solid #2563eb'
      el.style.outlineOffset = '3px'
      window.setTimeout(() => {
        el.style.outline = prevOutline
        el.style.outlineOffset = prevOffset
      }, 1800)
      return
    }
    if (attemptsLeft > 0) {
      window.setTimeout(() => tryScroll(attemptsLeft - 1), 60)
    }
  }
  window.requestAnimationFrame(() => tryScroll(6))
}
