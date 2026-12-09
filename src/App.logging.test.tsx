import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import * as repo from './db/repo'
import { useUI } from './store/ui'
import { go, history, LOG, pastSet, resetApp, todayIn } from './test/app'

/** End-to-end tests of logging sets in the exercise flyout. */
beforeEach(resetApp)

describe('exercise detail', () => {
  it('charts a weighted exercise as one estimated 1RM line, and shows the best one as a record', async () => {
    await history()
    render(<App />)
    fireEvent.click(await screen.findByRole('link', { name: /^Barbell Curl/ }))
    const progress = await screen.findByRole('region', { name: 'Progress' })
    // The first chart in a run also loads the charting library, which can take a while.
    expect(await within(progress).findByRole('img', { name: 'Estimated 1RM chart' }, { timeout: 5000 })).toBeInTheDocument()
    expect(within(progress).queryByRole('radiogroup', { name: 'Chart metric' })).not.toBeInTheDocument()
    // 50 × 10 → 66.7, shown to the nearest pound with the set it came from.
    const best = screen.getByText('Best e1RM').parentElement!
    expect(best).toHaveTextContent('67 lb')
    expect(best).toHaveTextContent('50 lb × 10')
  })

  it('shows every set of the last workout, to decide what to lift', async () => {
    await pastSet('seed:bench-press', 2, 135, 12, 0)
    await pastSet('seed:bench-press', 2, 135, 12, 1)
    await pastSet('seed:bench-press', 2, 135, 11, 2)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    expect((await within(flyout).findByText('Last')).parentElement!).toHaveTextContent('135 lb × 12, 12, 11')
  })

  it('charts bodyweight reps, and offers added weight only once some was added', async () => {
    await pastSet('seed:pull-up', 4, 0, 10)
    await pastSet('seed:pull-up', 2, 0, 12)
    await go('#/exercises/seed%3Apull-up')
    const { unmount } = render(<App />)
    let progress = await screen.findByRole('region', { name: 'Progress' })
    expect(await within(progress).findByRole('img', { name: 'Most reps chart' })).toBeInTheDocument()
    expect(within(progress).queryByRole('radiogroup', { name: 'Chart metric' })).not.toBeInTheDocument()
    unmount()

    await pastSet('seed:pull-up', 3, 25, 6)
    await pastSet('seed:pull-up', 1, 25, 7)
    render(<App />)
    progress = await screen.findByRole('region', { name: 'Progress' })
    fireEvent.click(await within(progress).findByRole('radio', { name: 'Added e1RM' }))
    expect(await within(progress).findByRole('img', { name: 'Added e1RM chart' })).toBeInTheDocument()
  })

  it('charts an assisted exercise by assistance only', async () => {
    await pastSet('seed:assisted-pull-up', 4, 40, 10)
    await pastSet('seed:assisted-pull-up', 2, 35, 10)
    await go('#/exercises/seed%3Aassisted-pull-up')
    render(<App />)
    const progress = await screen.findByRole('region', { name: 'Progress' })
    expect(await within(progress).findByRole('img', { name: 'Assistance chart' })).toBeInTheDocument()
    expect(within(progress).queryByRole('radiogroup', { name: 'Chart metric' })).not.toBeInTheDocument()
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
    expect(startCard).toHaveTextContent('Beat your weakest set by one rep')
    await waitFor(() => expect(screen.getByLabelText('lb')).toHaveValue(135))
    fireEvent.change(screen.getByLabelText('Reps'), { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: LOG }))

    const today = (await screen.findByRole('heading', { name: 'This workout' })).parentElement!
    expect(within(today).getByText('135 lb × 9')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Edit 135 lb × 8 on/ })).toBeInTheDocument()

    await go('#/')
    expect(await screen.findByRole('link', { name: /^Bench Press/ })).toHaveTextContent('1 set now')
  })
})

describe('workouts', () => {
  const HOUR = 1 / 24

  it('keeps sets less than an hour apart in the workout in progress', async () => {
    await pastSet('seed:bench-press', 50 / 60 / 24, 135, 8) // 50 min ago
    await pastSet('seed:barbell-curl', 20 / 60 / 24, 50, 10) // 20 min ago: the workout is still going
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    expect(await todayIn(flyout)).toHaveTextContent('135 lb × 8')
    expect(within(flyout).queryByRole('heading', { name: 'History' })?.parentElement).toHaveTextContent('No history yet')
  })

  it('treats an earlier session today, over an hour ago, as the last workout', async () => {
    await pastSet('seed:bench-press', 3 * HOUR, 135, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    const last = (await within(flyout).findByText('Last')).parentElement!
    expect(last).toHaveTextContent('135 lb × 8')
    // Bests are on the records card, not repeated in the glance card.
    expect(last.parentElement!).not.toHaveTextContent('Best')
    expect(within(flyout).getByText('Start with').parentElement!).toHaveTextContent('135 lb × 9')
    expect(within(flyout).queryByRole('heading', { name: 'This workout' })).not.toBeInTheDocument()
    // History rows carry the workout's start time on the 24-hour clock.
    const t = new Date(Date.now() - 3 * 3600_000)
    const hhmm = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
    expect(within(flyout).getByRole('heading', { name: 'History' }).parentElement!).toHaveTextContent(hhmm)
  })
})

describe('the Log button and pinned actions', () => {
  it('sits right under the steppers and names the set it will log; Save when editing stays pinned', async () => {
    await pastSet('seed:bench-press', 2, 135, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    const log = await within(flyout).findByRole('button', { name: LOG })
    expect(log.closest('[data-footer]')).toBeNull()
    expect(log.closest('section')).toContainElement(within(flyout).getByLabelText('Reps'))
    expect(log).toHaveTextContent('Log 135 lb × 9')
    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '6' } })
    fireEvent.change(within(flyout).getByLabelText('lb'), { target: { value: '140' } })
    expect(log).toHaveTextContent('Log 140 lb × 6')
    fireEvent.click(within(flyout).getByRole('button', { name: 'Edit exercise' }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit exercise' })
    expect(within(sheet).getByRole('button', { name: 'Save' }).closest('[data-footer]')).not.toBeNull()
    expect(within(sheet).getByRole('button', { name: 'Delete' }).closest('[data-footer]')).not.toBeNull()
  })
})

describe('suggestions', () => {
  it('prefills the first set from the suggestion, then suggests the next set after each one', async () => {
    // The last two workouts: every set reached 12 at 135 → today's suggestion is 140 × 8.
    await pastSet('seed:bench-press', 5, 135, 12, 0)
    await pastSet('seed:bench-press', 5, 135, 12, 1)
    await pastSet('seed:bench-press', 3, 135, 12, 0)
    await pastSet('seed:bench-press', 3, 135, 12, 1)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    const start = (await within(flyout).findByText('Start with')).parentElement!
    expect(start).toHaveTextContent('140 lb × 8')
    expect(start).toHaveTextContent('Hit 12 on every set twice → +5 lb')
    await waitFor(() => expect(within(flyout).getByLabelText('lb')).toHaveValue(140))
    expect(within(flyout).getByLabelText('Reps')).toHaveValue(8)

    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '6' } })
    fireEvent.click(within(flyout).getByRole('button', { name: LOG }))
    expect(await todayIn(flyout)).toHaveTextContent('140 lb × 6')
    // Under 8: ease off a step for the rest, on the glance card and in the steppers.
    const next = (await within(flyout).findByText('Next set')).parentElement!
    expect(next).toHaveTextContent('135 lb × 8')
    expect(next).toHaveTextContent('Under 8 → −5 lb for the rest')
    await waitFor(() => expect(within(flyout).getByLabelText('lb')).toHaveValue(135))
    expect(within(flyout).getByLabelText('Reps')).toHaveValue(8)
    expect(within(flyout).getByRole('button', { name: LOG })).toHaveTextContent('Log 135 lb × 8')
    // Home's Next says the same.
    await go('#/')
    expect(await screen.findByRole('link', { name: /^Bench Press/ })).toHaveTextContent('Next 135 lb × 8')
  })
})

describe('exercise kinds', () => {
  it('bodyweight exercises log reps only, with weight optional', async () => {
    await go('#/exercises/seed%3Apush-up')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Push-Up' })
    await within(flyout).findByRole('button', { name: LOG })
    expect(within(flyout).queryByLabelText(/lb/)).not.toBeInTheDocument()
    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '15' } })
    fireEvent.click(within(flyout).getByRole('button', { name: LOG }))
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
    fireEvent.click(within(flyout).getByRole('button', { name: LOG }))
    expect(await todayIn(flyout)).toHaveTextContent('40 lb assist × 8')
  })

  it('dead hang logs a time typed as min : sec', async () => {
    await go('#/exercises/seed%3Adead-hang')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Dead Hang' })
    await within(flyout).findByRole('button', { name: LOG })
    expect(within(flyout).queryByLabelText('Reps')).not.toBeInTheDocument()
    expect(within(flyout).queryByRole('timer')).not.toBeInTheDocument()
    // One m:ss field that fills from the right, like a timer: typing 1, 0, 5 gives 1:05.
    const time = within(flyout).getByLabelText('Time')
    fireEvent.focus(time)
    fireEvent.change(time, { target: { value: '1' } })
    expect(time).toHaveValue('0:01')
    fireEvent.change(time, { target: { value: '0:010' } })
    expect(time).toHaveValue('0:10')
    fireEvent.change(time, { target: { value: '0:105' } })
    expect(time).toHaveValue('1:05')
    // Backspace takes the last digit off.
    fireEvent.change(time, { target: { value: '1:0' } })
    expect(time).toHaveValue('0:10')
    fireEvent.change(time, { target: { value: '0:105' } })
    fireEvent.blur(time)
    fireEvent.click(within(flyout).getByRole('button', { name: LOG }))
    expect(await todayIn(flyout)).toHaveTextContent('1:05')
    expect(within(flyout).getByText('Longest hold')).toBeInTheDocument()

    // Seconds past 59 roll over into minutes when you leave the field; ± steps by 5 seconds.
    fireEvent.focus(time)
    fireEvent.change(time, { target: { value: '90' } })
    expect(time).toHaveValue('0:90')
    fireEvent.blur(time)
    expect(time).toHaveValue('1:30')
    fireEvent.click(within(flyout).getByRole('button', { name: 'Increase time' }))
    expect(time).toHaveValue('1:35')
  })

  it('times a hold with Start/Stop instead of typing it, and remembers the choice', async () => {
    await go('#/exercises/seed%3Adead-hang')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Dead Hang' })
    fireEvent.click(await within(flyout).findByRole('radio', { name: 'Timer' }))
    // Either/or: the timer replaces the time fields and Log set.
    expect(within(flyout).queryByLabelText('Time')).not.toBeInTheDocument()
    expect(within(flyout).queryByRole('button', { name: LOG })).not.toBeInTheDocument()
    expect(within(flyout).getByRole('timer', { name: 'Hold time' })).toHaveTextContent('0:00')

    const clock = vi.spyOn(Date, 'now')
    try {
      clock.mockReturnValue(1_000_000)
      fireEvent.click(within(flyout).getByRole('button', { name: 'Start timer' }))
      // Cancel throws the attempt away.
      fireEvent.click(within(flyout).getByRole('button', { name: 'Cancel' }))
      expect(within(flyout).getByRole('button', { name: 'Start timer' })).toBeInTheDocument()

      fireEvent.click(within(flyout).getByRole('button', { name: 'Start timer' }))
      // Can't switch to typing mid-hold.
      fireEvent.click(within(flyout).getByRole('radio', { name: 'Enter time' }))
      expect(within(flyout).getByRole('radio', { name: 'Timer' })).toHaveAttribute('aria-checked', 'true')
      clock.mockReturnValue(1_000_000 + 42_400)
      fireEvent.click(within(flyout).getByRole('button', { name: 'Stop & log' }))
    } finally {
      clock.mockRestore()
    }
    expect(await todayIn(flyout)).toHaveTextContent('0:42')
    expect(useUI.getState().holdMode).toBe('timer')

    // Back to typing: the fields hold the time just timed, for the next set.
    fireEvent.click(within(flyout).getByRole('radio', { name: 'Enter time' }))
    expect(within(flyout).getByLabelText('Time')).toHaveValue('0:42')
    expect(within(flyout).getByRole('button', { name: LOG })).toBeInTheDocument()
  })

  it('has no timer for exercises measured in reps, or when logging an earlier day', async () => {
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    await within(flyout).findByRole('button', { name: LOG })
    expect(within(flyout).queryByRole('radio', { name: 'Timer' })).not.toBeInTheDocument()
  })

  it('an earlier day\'s hold is always typed in, even in timer mode', async () => {
    useUI.setState({ holdMode: 'timer' })
    await go('#/exercises/seed%3Adead-hang')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Dead Hang' })
    fireEvent.click(await within(flyout).findByRole('button', { name: 'Log for an earlier day' }))
    expect(within(flyout).queryByRole('radio', { name: 'Timer' })).not.toBeInTheDocument()
    expect(within(flyout).queryByRole('timer')).not.toBeInTheDocument()
    expect(within(flyout).getByLabelText('Time')).toBeInTheDocument()
    expect(within(flyout).getByRole('button', { name: /^Log .* for / })).toBeInTheDocument()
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
    expect(await within(flyout).findByLabelText('Time')).toHaveValue('0:30')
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
    await within(flyout).findByRole('button', { name: LOG })
    // Logging is for today by default: no date field until you ask for one.
    expect(within(flyout).queryByLabelText('Date')).not.toBeInTheDocument()
    fireEvent.click(within(flyout).getByRole('button', { name: 'Log for an earlier day' }))
    // Starts on yesterday, in a clearly marked mode.
    expect(within(flyout).getByRole('note')).toHaveTextContent('Logging for')
    expect(within(flyout).getByRole('button', { name: /^Log .* for Yesterday$/ })).toBeInTheDocument()

    fireEvent.change(within(flyout).getByLabelText('Date'), { target: { value: '2025-06-01' } })
    fireEvent.change(within(flyout).getByLabelText('lb'), { target: { value: '185' } })
    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '5' } })
    fireEvent.click(within(flyout).getByRole('button', { name: /^Log .* for Sun, Jun 1, 2025$/ }))

    expect(await within(flyout).findByRole('button', { name: 'Edit 185 lb × 5 on Sun, Jun 1, 2025' })).toBeInTheDocument()
    expect(await screen.findByText('Logged 185 lb × 5 for Sun, Jun 1, 2025 ✓')).toBeInTheDocument()
    const [set] = await repo.setsForExercise('seed:bench-press')
    expect(new Date(set.performedAt).toDateString()).toBe(new Date(2025, 5, 1).toDateString())
    expect(within(flyout).queryByRole('heading', { name: 'This workout' })).not.toBeInTheDocument()

    // Stays on that day for more sets until you go back.
    expect(within(flyout).getByRole('button', { name: /^Log .* for Sun, Jun 1, 2025$/ })).toBeInTheDocument()
    fireEvent.click(within(flyout).getByRole('button', { name: 'Back to today' }))
    expect(within(flyout).getByRole('button', { name: LOG })).toBeInTheDocument()
    expect(within(flyout).queryByLabelText('Date')).not.toBeInTheDocument()
  })
})

describe('PRs', () => {
  const logIn = async (flyout: HTMLElement, weight: string, reps: string) => {
    fireEvent.change(await within(flyout).findByLabelText('lb'), { target: { value: weight } })
    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: reps } })
    fireEvent.click(within(flyout).getByRole('button', { name: LOG }))
  }

  it('celebrates a set that beats a record', async () => {
    await pastSet('seed:bench-press', 3, 135, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    await logIn(flyout, '140', '8')
    expect(await screen.findByText('🏆 New PR — Heaviest weight')).toBeInTheDocument()
  })

  it('names a reps PR by its load, since it may not be your most reps ever', async () => {
    await pastSet('seed:bench-press', 3, 135, 12)
    await pastSet('seed:bench-press', 2, 140, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    await logIn(flyout, '140', '9')
    expect(await screen.findByText('🏆 New PR — Most reps at this weight')).toBeInTheDocument()
    // The records card's "Most reps" is still the all-time most.
    expect(within(flyout).getByText('Most reps').nextElementSibling).toHaveTextContent('135 lb × 12')
  })

  it('never calls a set logged for an earlier day a PR', async () => {
    await pastSet('seed:bench-press', 3, 135, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    fireEvent.click(await within(flyout).findByRole('button', { name: 'Log for an earlier day' }))
    await logIn(flyout, '200', '8')
    expect(await screen.findByText('Logged 200 lb × 8 for Yesterday ✓')).toBeInTheDocument()
    expect(screen.queryByText(/New PR/)).not.toBeInTheDocument()
  })
})

describe('switching exercises', () => {
  it('closes a set being edited, so it never shows under another exercise', async () => {
    await pastSet('seed:bench-press', 3, 140, 8)
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /^Edit 140 lb × 8 on/ }))
    expect(await screen.findByRole('dialog', { name: 'Edit set' })).toBeInTheDocument()

    await go('#/exercises/seed%3Aassisted-pull-up')
    expect(await screen.findByRole('dialog', { name: 'Assisted Pull-Up' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Edit set' })).not.toBeInTheDocument()
  })
})

describe('undo', () => {
  it('confirms each logged set with an Undo that removes it', async () => {
    await go('#/exercises/seed%3Abench-press')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Bench Press' })
    fireEvent.change(await within(flyout).findByLabelText('lb'), { target: { value: '135' } })
    fireEvent.change(within(flyout).getByLabelText('Reps'), { target: { value: '8' } })
    fireEvent.click(within(flyout).getByRole('button', { name: LOG }))
    const toast = (await screen.findByText('Logged 135 lb × 8 ✓')).closest('[role="status"]') as HTMLElement
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect(await repo.setsForExercise('seed:bench-press')).toEqual([]))
    await waitFor(() => expect(within(flyout).queryByRole('heading', { name: 'This workout' })).not.toBeInTheDocument())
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
