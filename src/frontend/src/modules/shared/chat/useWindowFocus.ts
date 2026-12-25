import { useEffect, type RefObject } from 'react'

/** Moves the focus into a window when it opens and back to its button when it closes. */
export function useWindowFocus(
  firstControl: RefObject<HTMLElement | null>,
  openButton: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const button = openButton.current
    firstControl.current?.focus()
    return () => {
      if (button?.isConnected) button.focus()
    }
  }, [firstControl, openButton])
}
