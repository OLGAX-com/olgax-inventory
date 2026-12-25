type TabEvent = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>

/** The Tab key moves from the last control to the first one, so the focus stays in the window. */
export function keepFocusInside(event: TabEvent, container: HTMLElement | null) {
  if (event.key !== 'Tab' || !container) return
  const controls = [
    ...container.querySelectorAll<HTMLElement>(
      'button, input, select, textarea, a[href], [tabindex]',
    ),
  ].filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.hasAttribute('disabled') &&
      element.getClientRects().length > 0,
  )
  const first = controls[0]
  const last = controls[controls.length - 1]
  const leaving = document.activeElement === (event.shiftKey ? first : last)
  if (first && !leaving) return
  event.preventDefault()
  if (!first) container.focus()
  else (event.shiftKey ? last : first).focus()
}
