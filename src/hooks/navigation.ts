import { useLocation, useNavigate } from 'react-router'

/** Marks an exercise detail opened from the list, so closing it can go back instead of pushing a new entry. */
export const OPENED_FROM_LIST = { fromList: true }

/** Close the exercise detail flyout: step back if it was opened from the list, otherwise replace the URL with the list. */
export function useCloseExercise() {
  const navigate = useNavigate()
  const { state } = useLocation()
  return () => (state?.fromList ? navigate(-1) : navigate('/', { replace: true }))
}
