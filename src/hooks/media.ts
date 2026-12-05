import { useSyncExternalStore } from 'react'

/** Whether a CSS media query matches, kept up to date as the window resizes. False where matchMedia is missing. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia?.(query)
      mq?.addEventListener('change', onChange)
      return () => mq?.removeEventListener('change', onChange)
    },
    () => window.matchMedia?.(query).matches ?? false,
  )
}

/** Desktop width (Tailwind's `lg`): the list and the exercise sit side by side instead of in a drawer. */
export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)')

export const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
