/** Shared setup and helpers for the app-level (jsdom) tests. */
import { act, within } from '@testing-library/react'
import { db } from '../db/db'
import { useUI } from '../store/ui'

/** Fresh database, default view and the home screen, before each test. */
export async function resetApp() {
  useUI.setState({ split: 'bodyPart', group: null, holdMode: 'manual' })
  await db.delete()
  await db.open()
  window.location.hash = '#/'
}

export const go = async (hash: string) => {
  await act(async () => {
    window.location.hash = hash
  })
}

const DAY = 864e5

/** Write a set as if it was logged `daysAgo` days ago. */
export async function pastSet(exerciseId: string, daysAgo: number, weight: number, reps: number, i = 0) {
  const t = Date.now() - daysAgo * DAY + i * 60_000
  await db.sets.add({ id: `${exerciseId}-${daysAgo}-${i}`, exerciseId, performedAt: t, reps, weight, unit: 'lb', updatedAt: t, deleted: false })
}

/** Two arms workouts and one leg day, all in the past. */
export async function history() {
  await pastSet('seed:barbell-curl', 9, 45, 10)
  await pastSet('seed:barbell-curl', 2, 50, 10, 0)
  await pastSet('seed:barbell-curl', 2, 50, 9, 1)
  await pastSet('seed:tricep-pushdown', 2, 60, 12, 2)
  await pastSet('seed:back-squat', 5, 185, 5)
}

/** The "This workout" list inside an exercise flyout. */
export const todayIn = async (flyout: HTMLElement) => (await within(flyout).findByRole('heading', { name: 'This workout' })).parentElement!

/** The Log button, whose label names the set it logs ("Log 135 lb × 8"); not the "Log for an earlier day" link. */
export const LOG = /^Log (?!for an earlier day)/
