import type { CSSProperties, KeyboardEvent } from 'react'

const screenMargin = 16

/** Places a small menu below its button and keeps it inside the window. */
export function popupPosition(
  button: HTMLElement,
  size: { width: number; height: number; gap?: number; align?: 'left' | 'right' },
): CSSProperties {
  const { width, height, gap = 6, align = 'right' } = size
  const box = button.getBoundingClientRect()
  const left = align === 'right' ? box.right - width : box.left
  const keepInside = (value: number, largest: number) =>
    Math.max(screenMargin, Math.min(value, largest))
  return {
    left: keepInside(left, window.innerWidth - width - screenMargin),
    top: keepInside(box.bottom + gap, window.innerHeight - height),
  }
}

/**
 * Lets the user move through the buttons of a list with the arrow, Home and End keys.
 * Menus continue at the other end ("wrap"), long lists stop there. Returns the new button.
 */
export function moveFocus(event: KeyboardEvent<HTMLElement>, atEnd: 'wrap' | 'stop') {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return null
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
  if (!buttons.length) return null
  const last = buttons.length - 1
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const moved = current + (event.key === 'ArrowDown' ? 1 : -1)
  let next = atEnd === 'wrap' ? (moved + buttons.length) % buttons.length : moved
  if (event.key === 'Home') next = 0
  if (event.key === 'End') next = last
  const button = buttons[Math.max(0, Math.min(last, next))]
  event.preventDefault()
  button.focus()
  return button
}
