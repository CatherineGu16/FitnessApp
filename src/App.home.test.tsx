import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { db } from './db/db'
import * as repo from './db/repo'
import { useUI } from './store/ui'
import { disconnect } from './sync/engine'
import { go, history, pastSet, resetApp } from './test/app'

/** End-to-end tests of the home screen: lists, filters, splits, navigation. */
beforeEach(resetApp)

describe('home', () => {
  it('lists exercises done, grouped by body part, with last, best (when different) and next', async () => {
    await history()
    await pastSet('seed:back-squat', 1, 175, 5)
    render(<App />)
    const arms = await screen.findByRole('region', { name: 'Arms' })
    const curl = within(arms).getByRole('link', { name: /Barbell Curl/ })
    expect(curl).toHaveTextContent('Last 50 lb × 10 · 2d ago')
    expect(curl).toHaveTextContent('Next 50 lb × 10')
    // Best is the same as Last here, so it isn't repeated.
    expect(curl).not.toHaveTextContent('Best')
    const squat = within(screen.getByRole('region', { name: 'Legs' })).getByRole('link', { name: /Back Squat/ })
    expect(squat).toHaveTextContent('Last 175 lb × 5')
    expect(squat).toHaveTextContent('Best 185 lb × 5')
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
    const entries = window.history.length
    fireEvent.click(within(flyout).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.hash).toBe('#/')
    // Closing replaces the panel's history entry, so there's no "forward" left to reopen it.
    expect(window.history.length).toBe(entries)
    // (History traversal is asynchronous, so give it time to land before checking.)
    await act(async () => {
      window.history.forward()
      await new Promise((r) => setTimeout(r, 100))
    })
    expect(window.location.hash).toBe('#/')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('has no tab bar; the header gear opens Settings and Back returns to the list', async () => {
    render(<App />)
    await screen.findByRole('heading', { name: 'Exercises' })
    // The sync status is a dot: red until backed up; its label says why.
    const dot = screen.getByRole('link', { name: 'Not backed up' })
    expect(dot).toHaveAttribute('href', '#/settings#sync')
    expect(dot.querySelector('[data-synced]')).toHaveAttribute('data-synced', 'false')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { name: 'Exercises' })).toBeInTheDocument()
  })

  it('shows pinned exercises first, even ones not done yet, and only there', async () => {
    await history()
    await repo.toggleFavorite('seed:crunch')
    await repo.toggleFavorite('seed:tricep-pushdown')
    render(<App />)
    const pinned = await screen.findByRole('region', { name: 'Pinned' })
    // Untried: equipment and target muscle instead of an empty "no sets".
    expect(within(pinned).getByRole('link', { name: /^Crunch/ })).toHaveTextContent('Bodyweight · Abs')
    expect(within(pinned).getByRole('link', { name: /^Tricep Pushdown/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Arms' })).not.toHaveTextContent('Tricep Pushdown')
    expect(screen.getAllByRole('link', { name: /^Tricep Pushdown/ })).toHaveLength(1)
  })

  it('offers a way to browse before anything is logged, with untried exercises A–Z', async () => {
    render(<App />)
    const browse = await screen.findByRole('region', { name: 'Browse' })
    expect(browse).toHaveTextContent('No workouts yet')
    fireEvent.click(within(browse).getByRole('button', { name: 'Chest' }))
    expect(screen.getByRole('radio', { name: 'Chest' })).toHaveAttribute('aria-checked', 'true')
    const names = within(await screen.findByRole('region', { name: 'Not tried yet' }))
      .getAllByRole('link')
      .map((l) => l.querySelector('.font-semibold')!.textContent!)
    expect(names[0]).toBe('Assisted Dip')
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
  })

  it('search finds any exercise and opens it', async () => {
    render(<App />)
    fireEvent.change(await screen.findByLabelText('Search all exercises'), { target: { value: 'rdl' } })
    fireEvent.click(await screen.findByRole('button', { name: /^Romanian Deadlift/ }))
    const flyout = await screen.findByRole('dialog', { name: 'Romanian Deadlift' })
    expect(await within(flyout).findByRole('button', { name: 'Log set' })).toBeInTheDocument()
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

describe('swiping the exercise panel', () => {
  const swipe = (el: HTMLElement, fromX: number, toX: number, dy = 0) => {
    fireEvent.touchStart(el, { touches: [{ clientX: fromX, clientY: 300 }] })
    fireEvent.touchEnd(el, { changedTouches: [{ clientX: toX, clientY: 300 + dy }] })
  }

  it('closes on a swipe right, but not a swipe left, a vertical drag or a swipe inside a sheet', async () => {
    await history()
    render(<App />)
    fireEvent.click(within(await screen.findByRole('region', { name: 'Arms' })).getByRole('link', { name: /Barbell Curl/ }))
    const flyout = await screen.findByRole('dialog', { name: 'Barbell Curl' })
    const logButton = await within(flyout).findByRole('button', { name: 'Log set' })
    swipe(logButton, 300, 200)
    swipe(logButton, 200, 300, 150)
    expect(screen.getByRole('dialog', { name: 'Barbell Curl' })).toBeInTheDocument()

    fireEvent.click(within(flyout).getByRole('button', { name: /^Edit 50 lb × 10/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit set' })
    swipe(within(sheet).getByLabelText('Reps'), 100, 250)
    expect(screen.getByRole('dialog', { name: 'Barbell Curl' })).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))

    swipe(logButton, 100, 250)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.hash).toBe('#/')
  })
})

describe('swiping between chips', () => {
  const swipe = (el: HTMLElement, fromX: number, toX: number, dy = 0) => {
    fireEvent.touchStart(el, { touches: [{ clientX: fromX, clientY: 300 }] })
    fireEvent.touchEnd(el, { changedTouches: [{ clientX: toX, clientY: 300 + dy }] })
  }
  const selected = () => screen.getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true')!.textContent

  it('moves to the next or previous chip, but not past either end', async () => {
    await history()
    render(<App />)
    const list = (await screen.findByRole('region', { name: 'Arms' })).parentElement!.parentElement!
    expect(selected()).toBe('All')
    swipe(list, 300, 380) // right at the start: nothing before All
    expect(selected()).toBe('All')
    swipe(list, 400, 300) // left: next chip
    expect(selected()).toBe('Chest')
    swipe(list, 400, 300)
    expect(selected()).toBe('Back')
    swipe(list, 300, 400) // right: previous chip
    expect(selected()).toBe('Chest')
    for (let i = 0; i < 10; i++) swipe(list, 400, 300)
    expect(selected()).toBe('Full body')
  })

  it('ignores mostly vertical drags, short flicks and edge swipes (iOS back/forward)', async () => {
    await history()
    render(<App />)
    const list = (await screen.findByRole('region', { name: 'Arms' })).parentElement!.parentElement!
    swipe(list, 400, 300, 120) // scrolling the list
    swipe(list, 400, 360) // too short
    swipe(list, 10, 200) // from the left edge
    swipe(list, window.innerWidth - 5, 600) // from the right edge
    expect(selected()).toBe('All')
  })
})

describe('workout splits', () => {
  it('filters by push/pull/legs, upper/lower and Arnold as well as body part', async () => {
    await history()
    await pastSet('seed:bench-press', 4, 135, 8)
    render(<App />)
    await screen.findByRole('region', { name: 'Arms' })
    fireEvent.change(screen.getByRole('combobox', { name: 'Split' }), { target: { value: 'ppl' } })
    expect(await screen.findByRole('region', { name: 'Push' })).toHaveTextContent('Tricep Pushdown')
    expect(screen.getByRole('region', { name: 'Pull' })).toHaveTextContent('Barbell Curl')
    expect(screen.getByRole('radio', { name: 'Full body' })).toBeInTheDocument()
    // Rows name their general group when the heading doesn't.
    expect(within(screen.getByRole('region', { name: 'Push' })).getByRole('link', { name: /Bench Press/ })).toHaveTextContent('Bench PressChest')

    fireEvent.click(screen.getByRole('radio', { name: 'Push' }))
    expect(await screen.findByRole('region', { name: 'Chest' })).toHaveTextContent('Bench Press')
    expect(screen.getByRole('region', { name: 'Arms' })).toHaveTextContent('Tricep Pushdown')
    expect(screen.queryByText('Barbell Curl')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Not tried yet' })).toHaveTextContent('Iso-Lateral Chest Press')

    fireEvent.change(screen.getByRole('combobox', { name: 'Split' }), { target: { value: 'upperLower' } })
    expect(await screen.findByRole('region', { name: 'Upper' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Lower' })).toHaveTextContent('Back Squat')

    fireEvent.change(screen.getByRole('combobox', { name: 'Split' }), { target: { value: 'arnold' } })
    expect(await screen.findByRole('region', { name: 'Chest & Back' })).toHaveTextContent('Bench Press')
    expect(screen.getByRole('region', { name: 'Shoulders & Arms' })).toHaveTextContent('Barbell Curl')
  })

  it('carries a saved body-area filter over to the Body part split', async () => {
    localStorage.setItem('ui', JSON.stringify({ state: { areaFilter: 'arms', theme: 'dark' }, version: 0 }))
    await useUI.persist.rehydrate()
    expect(useUI.getState()).toMatchObject({ split: 'bodyPart', group: 'arms' })
    localStorage.removeItem('ui')
  })
})

describe('other screens', () => {
  it('renders settings with lb default and a username + access key connect form', async () => {
    render(<App />)
    await go('#/settings')
    expect(await screen.findByRole('radio', { name: 'lb' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('GitHub username')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Access key/)).toHaveAttribute('type', 'password')
    // No repo name or "remember" choice to fill in; setup links go straight to GitHub.
    expect(screen.queryByPlaceholderText(/repo/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Remember on this device/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create a new repo' })).toHaveAttribute('href', 'https://github.com/new')
    expect(screen.getByRole('link', { name: 'Create a fine-grained access key' })).toHaveAttribute('href', 'https://github.com/settings/personal-access-tokens/new')
  })

  it('connects to <username>/fitness-data and keeps the key on this device', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url)
      if (url.endsWith('/repos/cathy/fitness-data')) {
        return new Response(JSON.stringify({ full_name: 'cathy/fitness-data', private: true, permissions: { push: true } }), { status: 200 })
      }
      return new Response('[]', { status: 404 })
    })
    try {
      render(<App />)
      await go('#/settings')
      fireEvent.change(await screen.findByLabelText('GitHub username'), { target: { value: ' cathy ' } })
      fireEvent.change(screen.getByLabelText(/^Access key/), { target: { value: 'github_pat_abc' } })
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
      expect(await screen.findByText('cathy/fitness-data')).toBeInTheDocument()
      expect(calls[0]).toBe('https://api.github.com/repos/cathy/fitness-data')
      expect((await db.local.get('sync.token'))?.value).toBe('github_pat_abc')
    } finally {
      await act(async () => void (await disconnect()))
      vi.unstubAllGlobals()
    }
  })

  it('explains a missing repo in plain words', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }))
    try {
      render(<App />)
      await go('#/settings')
      fireEvent.change(await screen.findByLabelText('GitHub username'), { target: { value: 'cathy' } })
      fireEvent.change(screen.getByLabelText(/^Access key/), { target: { value: 'github_pat_abc' } })
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
      expect(await screen.findByText(/Couldn't find a repo named fitness-data on cathy's GitHub/)).toBeInTheDocument()
      expect(await db.local.get('sync.token')).toBeUndefined()
    } finally {
      vi.unstubAllGlobals()
    }
  })

})
