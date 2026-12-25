import { useRef } from 'react'

/** Gives the focus back to the button that opened a window, also after a menu was open in between. */
export function useDialogFocus() {
  const button = useRef<HTMLButtonElement | null>(null)
  return {
    remember(trigger: HTMLButtonElement) {
      // Safari does not focus a button on click, so this is done here.
      trigger.focus()
      button.current = trigger
    },
    restore() {
      requestAnimationFrame(() => {
        if (button.current?.isConnected) button.current.focus({ preventScroll: true })
      })
    },
  }
}
