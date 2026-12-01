import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { db } from './db/db'
import * as repo from './db/repo'
import { useUI } from './store/ui'

/** End-to-end smoke tests of the main gym flow, in jsdom. */
beforeEach(async () => {
  useUI.setState({ areaFilter: null })
  await db.delete()
  await db.open()
  window.location.hash = '#/'
})

const go = async (hash: string) => {
  await act(async () => {
    window.location.hash = hash
  })
}

const DAY = 864e5

/** Write a set as if it was logged `daysAgo` days ago. */
async function pastSet(exerciseId: string, daysAgo: number, weight: number, reps: number, i = 0) {
  const t = Date.now() - daysAgo * DAY + i * 60_000
  await db.sets.add({ id: `${exerciseId}-${daysAgo}-${i}`, exerciseId, performedAt: t, reps, weight, unit: 'lb', updatedAt: t, deleted: false })
}

/** Two arms workouts and one leg day, all in the past. */
async function history() {
  await pastSet('seed:barbell-curl', 9, 45, 10)
  await pastSet('seed:barbell-curl', 2, 50, 10, 0)
  await pastSet('seed:barbell-curl', 2, 50, 9, 1)
  await pastSet('seed:tricep-pushdown', 2, 60, 12, 2)
  await pastSet('seed:back-squat', 5, 185, 5)
}

describe('home', () => {
  it('lists exercises done, grouped by body part, with last and best', async () => {
    await history()
    render(<App />)
    const arms = await screen.findByRole('region', { name: 'Arms' })
    const curl = within(arms).getByRole('link', { name: /Barbell Curl/ })
    expect(curl).toHaveTextContent('Last 50 lb × 10 · 2d ago')
    expect(curl).toHaveTextContent('Best 50 lb × 10')
    expect(within(arms).getByRole('link', { name: /Tricep Pushdown/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Legs' })).getByRole('link', { name: /Back Squat/ })).toBeInTheDocument()
    // Only areas you've trained, and no session/timer UI.
    expect(screen.queryByRole('region', { name: 'Chest' })).not.toBeInTheDocument()
    expect(screen.queryByText(/session/i)).not.toBeInTheDocument()
  })

  it('opens details in a flyout over the list and closes back to it', async () => {
    await history()
    render(<App />)
    fireEvent.click(within(await screen.findByRole('region', { name: 'Arms' })).getByRole('link', { name: /Barbell Curl/ }))
    const flyout = await screen.findByRole('dialog', { name: 'Barbell Curl' })
    expect(await within(flyout).findByRole('button', { name: 'Log set' })).toBeInTheDocument()
    // The list stays underneath.
    expect(screen.getByRole('region', { name: 'Legs' })).toBeInTheDocument()
    fireEvent.click(within(flyout).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.hash).toBe('#/')
  })

  it('has no tab bar; the header gear opens Settings and Back returns to the list', async () => {
    render(<App />)
    await screen.findByRole('heading', { name: 'Exercises' })
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { name: 'Exercises' })).toBeInTheDocument()
  })

  it('shows pinned exercises first, even ones not done yet', async () => {
    await history()
    await repo.toggleFavorite('seed:crunch')
    render(<App />)
    const pinned = await screen.findByRole('region', { name: 'Pinned' })
    expect(within(pinned).getByRole('link', { name: /^Crunch/ })).toHaveTextContent('No sets yet')
  })

  it('shows an empty state before anything is logged', async () => {
    render(<App />)
    expect(await screen.findByText('No workouts yet')).toBeInTheDocument()
  })

  it('search finds any exercise and opens it', async () => {
    render(<App />)
    fireEvent.change(await screen.findByLabelText('Search all exercises'), { target: { value: 'rdl' } })
    fireEvent.click(await screen.findByRole('button', { name: /^Romanian Deadlift/ }))
    const flyout = await screen.findByRole('dialog', { name: 'Romanian Deadlift' })
    expect(await within(flyout).findByRole('button', { name: 'Log set' })).toBeInTheDocument()
  })
})

describe('exercise detail', () => {
  it('charts progress per day and switches metric', async () => {
    await history()
    render(<App />)
    fireEvent.click(within(await screen.findByRole('region', { name: 'Arms' })).getByRole('link', { name: /Barbell Curl/ }))
    const progress = await screen.findByRole('region', { name: 'Progress' })
    expect(await within(progress).findByRole('img', { name: 'Top weight chart' })).toBeInTheDocument()
    fireEvent.click(within(progress).getByRole('radio', { name: 'Reps' }))
    expect(await within(progress).findByRole('img', { name: 'Most reps chart' })).toBeInTheDocument()
  })

  it('needs two days of data before drawing a trend', async () => {
    await history()
    await go('#/exercises/seed%3Atricep-pushdown')
    render(<App />)
    expect(await screen.findByText('Log this on two different days to see a trend.')).toBeInTheDocument()
  })

  it('logs a set into today, keeps past days in history, and the exercise shows up on home', async () => {
    await pastSet('seed:bench-press', 3, 135, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const startCard = (await screen.findByText('Start with')).parentElement!
    expect(within(startCard).getByText('135 lb × 9')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('lb')).toHaveValue(135))
    fireEvent.change(screen.getByLabelText('Reps'), { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }))

    const today = (await screen.findByRole('heading', { name: 'Today' })).parentElement!
    expect(within(today).getByText('135 lb × 9')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Edit 135 lb × 8 on/ })).toBeInTheDocument()

    await go('#/')
    const chest = await screen.findByRole('region', { name: 'Chest' })
    expect(within(chest).getByRole('link', { name: /Bench Press/ })).toHaveTextContent('1 set today')
  })
})

/** The "Today" list inside an exercise flyout. */
const todayIn = async (flyout: HTMLElement) => (await within(flyout).findByRole('heading', { name: 'Today' })).parentElement!

describe('suggestions', () => {
  it('prefills the first set of the day from the suggestion, and the suggestion holds for the rest of the day', async () => {
    // Last workout: every set reached 12 at 135 → today's suggestion is 140 × 8.
    await pastSet('seed:bench-press', 3, 135, 12, 0)
    await pastSet('seed:bench-press', 3, 135, 12, 1)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    const start = (await within(flyout).findByText('Start with')).parentElement!
    expect(start).toHaveTextContent('140 lb × 8')
    expect(start).toHaveTextContent('+5 lb')
    await waitFor(() => expect(within(flyout).getByLabelText('lb')).toHaveValue(140))
    expect(within(flyout).getByLabelText('Reps')).toHaveValue(8)

    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '6' } })
    fireEvent.click(within(flyout).getByRole('button', { name: 'Log set' }))
    expect(await todayIn(flyout)).toHaveTextContent('140 lb × 6')
    // Same plan all day; the next set copies the one just logged.
    expect(start).toHaveTextContent('140 lb × 8')
    expect(within(flyout).getByLabelText('Reps')).toHaveValue(6)
  })
})

describe('exercise kinds', () => {
  it('bodyweight exercises log reps only, with weight optional', async () => {
    await go('#/exercises/seed%3Apush-up')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Push-Up' })
    await within(flyout).findByRole('button', { name: 'Log set' })
    expect(within(flyout).queryByLabelText(/lb/)).not.toBeInTheDocument()
    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '15' } })
    fireEvent.click(within(flyout).getByRole('button', { name: 'Log set' }))
    await waitFor(async () => expect(await repo.setsForExercise('seed:push-up')).toMatchObject([{ reps: 15, weight: 0 }]))
    expect(await todayIn(flyout)).toHaveTextContent('BW × 15')

    fireEvent.click(within(flyout).getByRole('button', { name: '+ Add weight' }))
    expect(within(flyout).getByLabelText('Added lb')).toHaveValue(0)
  })

  it('assisted pull-up is separate from the bodyweight pull-up and logs assistance', async () => {
    render(<App />)
    fireEvent.change(await screen.findByLabelText('Search all exercises'), { target: { value: 'pull-up' } })
    expect(await screen.findByRole('button', { name: /^Pull-Up/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Assisted Pull-Up/ }))
    const flyout = await screen.findByRole('dialog', { name: 'Assisted Pull-Up' })
    await waitFor(() => expect(within(flyout).getByLabelText('Assist lb')).toHaveValue(40))
    fireEvent.click(within(flyout).getByRole('button', { name: 'Log set' }))
    expect(await todayIn(flyout)).toHaveTextContent('40 lb assist × 8')
  })

  it('dead hang logs time only', async () => {
    await go('#/exercises/seed%3Adead-hang')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Dead Hang' })
    await within(flyout).findByRole('button', { name: 'Log set' })
    expect(within(flyout).queryByLabelText('Reps')).not.toBeInTheDocument()
    fireEvent.change(within(flyout).getByLabelText('Seconds'), { target: { value: '75' } })
    fireEvent.click(within(flyout).getByRole('button', { name: 'Log set' }))
    expect(await todayIn(flyout)).toHaveTextContent('1:15')
    expect(within(flyout).getByText('Longest hold')).toBeInTheDocument()
  })

  it('the + button adds a new exercise to the library and opens it', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add exercise' }))
    const sheet = await screen.findByRole('dialog', { name: 'New exercise' })
    fireEvent.change(within(sheet).getByPlaceholderText(/Landmine/), { target: { value: 'L-Sit' } })
    fireEvent.change(within(sheet).getByRole('combobox'), { target: { value: 'abs' } })
    fireEvent.click(within(sheet).getByRole('button', { name: /^Timed/ }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add exercise' }))
    const flyout = await screen.findByRole('dialog', { name: 'L-Sit' })
    expect(await within(flyout).findByLabelText('Seconds')).toBeInTheDocument()
    expect((await repo.listExercises()).find((e) => e.name === 'L-Sit')).toMatchObject({ kind: 'time', subGroup: 'abs', isCustom: true })
  })
})

describe('area filter', () => {
  it('isolates one area, including exercises not tried yet, and remembers the choice', async () => {
    await history()
    const { unmount } = render(<App />)
    await screen.findByRole('region', { name: 'Legs' })
    fireEvent.click(screen.getByRole('radio', { name: 'Arms' }))
    expect(screen.getByRole('region', { name: 'Arms' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Legs' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Not tried yet' })).getByRole('link', { name: /Skull Crusher/ })).toBeInTheDocument()

    unmount()
    render(<App />)
    expect(await screen.findByRole('radio', { name: 'Arms' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'All' }))
    expect(await screen.findByRole('region', { name: 'Legs' })).toBeInTheDocument()
  })
})

describe('other screens', () => {
  it('renders settings with lb default and the GitHub connect form', async () => {
    render(<App />)
    await go('#/settings')
    expect(await screen.findByRole('radio', { name: 'lb' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByPlaceholderText(/Fine-grained token/)).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled()
  })
})
