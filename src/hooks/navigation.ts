import { useNavigate } from 'react-router'

/**
 * Close the exercise detail flyout. Opening one adds a history entry, so iOS's back swipe (from the
 * left edge) closes it. Closing *replaces* that entry with the list rather than stepping back, so
 * there's no "forward" entry left behind for a right-edge swipe to reopen a panel you closed.
 */
export function useCloseExercise() {
  const navigate = useNavigate()
  return () => navigate('/', { replace: true })
}
