/**
 * Parses a deep-link navigation token in the form `"page"` or `"page:section"`.
 * Falls back cleanly to `fallbackPage` when the page portion is unrecognized.
 */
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

/**
 * Smoothly scrolls to a DOM section element matching `${prefix}${section}` and briefly highlights it via CSS.
 */
export function scrollToTargetSection(prefix: 'wm-section-' | 'ws-section-', section?: string) {
  if (!section || typeof document === 'undefined') return
  const fullId = section.startsWith(prefix) ? section : `${prefix}${section}`
  const tryScroll = (attemptsLeft: number) => {
    const el = document.getElementById(fullId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el.classList.add('wm-section-highlight')
      window.setTimeout(() => {
        el.classList.remove('wm-section-highlight')
      }, 1800)
      return
    }
    if (attemptsLeft > 0) {
      window.setTimeout(() => tryScroll(attemptsLeft - 1), 60)
    }
  }
  window.requestAnimationFrame(() => tryScroll(6))
}
