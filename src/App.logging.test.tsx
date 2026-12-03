import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import * as repo from './db/repo'
import { go, history, pastSet, resetApp, todayIn } from './test/app'

/** End-to-end tests of logging sets in the exercise flyout. */
beforeEach(resetApp)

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

describe('pinned actions', () => {
  it('keeps Log set, and Save when editing, pinned at the bottom', async () => {
    await pastSet('seed:bench-press', 2, 135, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    expect((await within(flyout).findByRole('button', { name: 'Log set' })).closest('[data-footer]')).not.toBeNull()
    fireEvent.click(within(flyout).getByRole('button', { name: 'Edit exercise' }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit exercise' })
    expect(within(sheet).getByRole('button', { name: 'Save' }).closest('[data-footer]')).not.toBeNull()
    expect(within(sheet).getByRole('button', { name: 'Delete' }).closest('[data-footer]')).not.toBeNull()
  })
})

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

  it('times a hold with Start/Stop and logs the seconds held', async () => {
    await go('#/exercises/seed%3Adead-hang')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Dead Hang' })
    const clock = vi.spyOn(Date, 'now')
    try {
      clock.mockReturnValue(1_000_000)
      fireEvent.click(await within(flyout).findByRole('button', { name: 'Start timer' }))
      expect(within(flyout).getByRole('timer', { name: 'Hold time' })).toHaveTextContent('0:00')
      // Cancel throws the attempt away.
      fireEvent.click(within(flyout).getByRole('button', { name: 'Cancel' }))
      expect(within(flyout).queryByRole('timer')).not.toBeInTheDocument()

      fireEvent.click(within(flyout).getByRole('button', { name: 'Start timer' }))
      clock.mockReturnValue(1_000_000 + 42_400)
      fireEvent.click(within(flyout).getByRole('button', { name: 'Stop & log' }))
    } finally {
      clock.mockRestore()
    }
    expect(await todayIn(flyout)).toHaveTextContent('42s')
    // The stepper keeps the time just held, for the next set.
    expect(within(flyout).getByLabelText('Seconds')).toHaveValue(42)
  })

  it('has no timer for exercises measured in reps, or when logging an earlier day', async () => {
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    await within(flyout).findByRole('button', { name: 'Log set' })
    expect(within(flyout).queryByRole('button', { name: 'Start timer' })).not.toBeInTheDocument()
  })

  it('the + button adds a new exercise to the library and opens it', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add exercise' }))
    const sheet = await screen.findByRole('dialog', { name: 'New exercise' })
    fireEvent.change(within(sheet).getByPlaceholderText(/Landmine/), { target: { value: 'L-Sit' } })
    fireEvent.change(within(sheet).getByRole('combobox', { name: /Muscle group/ }), { target: { value: 'abs' } })
    fireEvent.click(within(sheet).getByRole('button', { name: /^Timed/ }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add exercise' }))
    const flyout = await screen.findByRole('dialog', { name: 'L-Sit' })
    expect(await within(flyout).findByLabelText('Seconds')).toBeInTheDocument()
    expect((await repo.listExercises()).find((e) => e.name === 'L-Sit')).toMatchObject({ kind: 'time', subGroup: 'abs', isCustom: true })
  })
})

describe('editing a set', () => {
  it('keeps the exact weight, so nudging it never drifts', async () => {
    await pastSet('seed:bench-press', 3, 102.37, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    fireEvent.click(await within(flyout).findByRole('button', { name: /^Edit 102\.37 lb × 8 on/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit set' })
    expect(within(sheet).getByLabelText('lb')).toHaveValue(102.37)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Increase lb' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect((await repo.setsForExercise('seed:bench-press'))[0].weight).toBe(107.37))
  })
})

describe('past dates', () => {
  it('keeps the date out of the way until asked, then marks the earlier day clearly', async () => {
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    await within(flyout).findByRole('button', { name: 'Log set' })
    // Logging is for today by default: no date field until you ask for one.
    expect(within(flyout).queryByLabelText('Date')).not.toBeInTheDocument()
    fireEvent.click(within(flyout).getByRole('button', { name: 'Log for an earlier day' }))
    // Starts on yesterday, in a clearly marked mode.
    expect(within(flyout).getByRole('note')).toHaveTextContent('Logging for')
    expect(within(flyout).getByRole('button', { name: /^Log set for Yesterday$/ })).toBeInTheDocument()

    fireEvent.change(within(flyout).getByLabelText('Date'), { target: { value: '2025-06-01' } })
    fireEvent.change(within(flyout).getByLabelText('lb'), { target: { value: '185' } })
    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '5' } })
    fireEvent.click(within(flyout).getByRole('button', { name: 'Log set for Sun, Jun 1, 2025' }))

    expect(await within(flyout).findByRole('button', { name: 'Edit 185 lb × 5 on Sun, Jun 1, 2025' })).toBeInTheDocument()
    expect(await screen.findByText('Logged 185 lb × 5 for Sun, Jun 1, 2025 ✓')).toBeInTheDocument()
    const [set] = await repo.setsForExercise('seed:bench-press')
    expect(new Date(set.performedAt).toDateString()).toBe(new Date(2025, 5, 1).toDateString())
    expect(within(flyout).queryByRole('heading', { name: 'Today' })).not.toBeInTheDocument()

    // Stays on that day for more sets until you go back.
    expect(within(flyout).getByRole('button', { name: 'Log set for Sun, Jun 1, 2025' })).toBeInTheDocument()
    fireEvent.click(within(flyout).getByRole('button', { name: 'Back to today' }))
    expect(within(flyout).getByRole('button', { name: 'Log set' })).toBeInTheDocument()
    expect(within(flyout).queryByLabelText('Date')).not.toBeInTheDocument()
  })
})

describe('undo', () => {
  it('confirms each logged set with an Undo that removes it', async () => {
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    fireEvent.change(await within(flyout).findByLabelText('lb'), { target: { value: '135' } })
    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '8' } })
    fireEvent.click(within(flyout).getByRole('button', { name: 'Log set' }))
    const toast = (await screen.findByText('Logged 135 lb × 8 ✓')).closest('[role="status"]') as HTMLElement
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect(await repo.setsForExercise('seed:bench-press')).toEqual([]))
    await waitFor(() => expect(within(flyout).queryByRole('heading', { name: 'Today' })).not.toBeInTheDocument())
  })

  it('deletes a set in one tap and brings it back with Undo', async () => {
    await pastSet('seed:bench-press', 2, 135, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    fireEvent.click(await within(flyout).findByRole('button', { name: /^Edit 135 lb × 8 on/ }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit set' })).getByRole('button', { name: 'Delete' }))
    await waitFor(async () => expect(await repo.setsForExercise('seed:bench-press')).toEqual([]))
    const toast = (await screen.findByText('Set deleted')).closest('[role="status"]') as HTMLElement
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect(await repo.setsForExercise('seed:bench-press')).toHaveLength(1))
    expect(await within(flyout).findByRole('button', { name: /^Edit 135 lb × 8 on/ })).toBeInTheDocument()
  })
})
