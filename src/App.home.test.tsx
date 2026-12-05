import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { db } from './db/db'
import * as repo from './db/repo'
import { useUI } from './store/ui'
import { disconnect } from './sync/engine'
import { go, history, LOG, pastSet, resetApp } from './test/app'

/** End-to-end tests of the home screen: lists, filters, splits, navigation. */
beforeEach(resetApp)

describe('home', () => {
  it('Recents lists what you have done by when, under each workout, with last, best (when different) and next', async () => {
    await history()
    await pastSet('seed:back-squat', 1, 175, 5)
    render(<App />)
    expect(await screen.findByRole('radio', { name: 'Recents' })).toHaveAttribute('aria-checked', 'true')
    const curl = await screen.findByRole('link', { name: /^Barbell Curl/ })
    expect(curl).toHaveTextContent('Last 50 lb × 10 · 2d ago')
    expect(curl).toHaveTextContent('Next 50 lb × 10')
    // Best is the same as Last here, so it isn't repeated.
    expect(curl).not.toHaveTextContent('Best')
    const squat = screen.getByRole('link', { name: /^Back Squat/ })
    expect(squat).toHaveTextContent('Last 175 lb × 5')
    expect(squat).toHaveTextContent('Best 185 lb × 5')

    // Most recently done first; each workout headed by its date and 24-hour start time.
    const order = screen.getAllByRole('link', { name: /^(Barbell Curl|Triceps Pushdown|Back Squat)/ }).map((l) => l.querySelector('.font-semibold')!.textContent)
    expect(order).toEqual(['Back Squat', 'Triceps Pushdown', 'Barbell Curl'])
    const sections = screen.getAllByRole('region')
    expect(sections).toHaveLength(2)
    expect(sections[0]).toHaveTextContent('Yesterday')
    expect(sections[1]).toHaveTextContent(/\d\d:\d\d/)
    // Curl and pushdown (two minutes apart, two days ago) are one workout.
    expect(within(sections[1]).getAllByRole('link')).toHaveLength(2)
    expect(screen.queryByText(/session/i)).not.toBeInTheDocument()
  })

  it('opens details in a flyout over the list and closes back to it', async () => {
    await history()
    render(<App />)
    fireEvent.click(await screen.findByRole('link', { name: /^Barbell Curl/ }))
    const flyout = await screen.findByRole('dialog', { name: 'Barbell Curl' })
    expect(await within(flyout).findByRole('button', { name: LOG })).toBeInTheDocument()
    // The list stays underneath.
    expect(screen.getByRole('link', { name: /^Back Squat/ })).toBeInTheDocument()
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
    expect(within(pinned).getByRole('link', { name: /^Triceps Pushdown/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^Triceps Pushdown/ })).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: /^Barbell Curl/ })).toHaveLength(1)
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
    expect(await within(flyout).findByRole('button', { name: LOG })).toBeInTheDocument()
  })

  it('lists name matches first, done before then A–Z, then keyword matches; ✕ and Escape clear it', async () => {
    await pastSet('seed:skull-crusher', 3, 60, 10)
    await pastSet('seed:triceps-extension', 2, 50, 10)
    render(<App />)
    const field = await screen.findByLabelText('Search all exercises')
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
    fireEvent.change(field, { target: { value: 'tricep extension' } })
    const results = await screen.findByRole('list', { name: 'Search results' })
    const names = within(results)
      .getAllByRole('button')
      .map((b) => b.querySelector('.font-semibold')!.firstChild!.textContent)
    // The machine one was done before, so it leads the name matches, then A–Z; Skull Crushers match by alias.
    expect(names).toEqual([
      'Machine Triceps Extension',
      'Cable Overhead Triceps Extension',
      'Dumbbell Overhead Triceps Extension',
      'EZ-Bar Overhead Triceps Extension',
      'Skull Crusher',
      'Dumbbell Skull Crusher',
    ])
    expect(results).toHaveTextContent('Other matches')

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(field).toHaveValue('')
    expect(screen.queryByRole('list', { name: 'Search results' })).not.toBeInTheDocument()
    fireEvent.change(field, { target: { value: 'lats' } })
    expect(await screen.findByRole('list', { name: 'Search results' })).not.toHaveTextContent('Lateral Raise')
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(field).toHaveValue('')
  })
})

describe('area filter', () => {
  it('isolates one area, including exercises not tried yet, and remembers the choice', async () => {
    await history()
    const { unmount } = render(<App />)
    await screen.findByRole('link', { name: /^Back Squat/ })
    fireEvent.click(screen.getByRole('radio', { name: 'Arms' }))
    expect(screen.getByRole('region', { name: 'Arms' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Legs' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Not tried yet' })).getByRole('link', { name: /^Skull Crusher/ })).toBeInTheDocument()

    unmount()
    render(<App />)
    expect(await screen.findByRole('radio', { name: 'Arms' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Recents' }))
    expect(await screen.findByRole('link', { name: /^Back Squat/ })).toBeInTheDocument()
  })
})

describe('the exercise drawer', () => {
  const drag = (el: HTMLElement, dy: number, dx = 0) => {
    fireEvent.touchStart(el, { touches: [{ clientX: 200, clientY: 200 }] })
    fireEvent.touchMove(el, { touches: [{ clientX: 200 + dx / 2, clientY: 200 + dy / 2 }] })
    fireEvent.touchMove(el, { touches: [{ clientX: 200 + dx, clientY: 200 + dy }] })
    fireEvent.touchEnd(el, { changedTouches: [{ clientX: 200 + dx, clientY: 200 + dy }] })
  }

  it('drags down to close, but not for a short drag, a sideways one, or one inside a sheet', async () => {
    await history()
    render(<App />)
    fireEvent.click(await screen.findByRole('link', { name: /^Barbell Curl/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Barbell Curl' })
    const log = await within(drawer).findByRole('button', { name: LOG })
    drag(log, 40) // too short: it settles back
    drag(log, 200, 300) // mostly sideways
    drag(log, -200) // upwards
    expect(screen.getByRole('dialog', { name: 'Barbell Curl' })).toBeInTheDocument()
    expect(drawer.style.transform).toBe('')

    fireEvent.click(within(drawer).getByRole('button', { name: /^Edit 50 lb × 10/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit set' })
    drag(within(sheet).getByLabelText('Reps'), 300)
    expect(screen.getByRole('dialog', { name: 'Barbell Curl' })).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))

    drag(log, 300)
    // It slides away, then closes.
    expect(drawer.style.transform).toBe('translateY(100%)')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.hash).toBe('#/')
  })
  it('closes on a quick flick, and from the title bar even when scrolled down; ✕ is top right', async () => {
    await history()
    render(<App />)
    fireEvent.click(await screen.findByRole('link', { name: /^Barbell Curl/ }))
    let drawer = await screen.findByRole('dialog', { name: 'Barbell Curl' })
    await within(drawer).findByRole('button', { name: LOG })
    const header = drawer.querySelector('header')!
    // ✕ comes after Pin and Edit, at the right.
    expect(within(header).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Pin', 'Edit exercise', 'Close'])

    // A slow 60 px drag isn't enough; a quick 60 px flick is.
    const clock = vi.spyOn(Date, 'now')
    try {
      const log = await within(drawer).findByRole('button', { name: LOG })
      clock.mockReturnValue(1000)
      fireEvent.touchStart(log, { touches: [{ clientX: 200, clientY: 200 }] })
      fireEvent.touchMove(log, { touches: [{ clientX: 200, clientY: 260 }] })
      clock.mockReturnValue(2000)
      fireEvent.touchEnd(log)
      expect(drawer.style.transform).toBe('')
      clock.mockReturnValue(3000)
      fireEvent.touchStart(log, { touches: [{ clientX: 200, clientY: 200 }] })
      fireEvent.touchMove(log, { touches: [{ clientX: 200, clientY: 260 }] })
      clock.mockReturnValue(3060)
      fireEvent.touchEnd(log)
    } finally {
      clock.mockRestore()
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    // Scrolled down: dragging the content scrolls it, dragging the title bar still closes.
    fireEvent.click(screen.getByRole('link', { name: /^Barbell Curl/ }))
    drawer = await screen.findByRole('dialog', { name: 'Barbell Curl' })
    const scroller = drawer.querySelector('.overflow-y-auto') as HTMLElement
    scroller.scrollTop = 300
    drag(await within(drawer).findByRole('button', { name: LOG }), 300)
    expect(screen.getByRole('dialog', { name: 'Barbell Curl' })).toBeInTheDocument()
    drag(within(drawer).getByRole('heading', { name: 'Barbell Curl' }), 300)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('desktop', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(min-width: 1024px)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    return () => vi.unstubAllGlobals()
  })

  it('shows the list on the left and the open exercise in the right-hand panel, not a modal', async () => {
    await history()
    render(<App />)
    const panel = await screen.findByRole('region', { name: 'Exercise details' })
    expect(panel).toHaveTextContent('No exercise open')

    fireEvent.click(await screen.findByRole('link', { name: /^Barbell Curl/ }))
    expect(await screen.findByRole('region', { name: 'Barbell Curl' })).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Barbell Curl' })).findByRole('button', { name: LOG })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // The list stays usable beside it, with the open exercise highlighted.
    expect(screen.getByRole('link', { name: /^Barbell Curl/ })).toHaveAttribute('aria-current', 'page')
    fireEvent.click(screen.getByRole('link', { name: /^Back Squat/ }))
    expect(await screen.findByRole('region', { name: 'Back Squat' })).toBeInTheDocument()

    // The panel is always there, so it has no ✕; going back to the list empties it.
    const squat = screen.getByRole('region', { name: 'Back Squat' })
    expect(await within(squat).findByRole('button', { name: 'Edit exercise' })).toBeInTheDocument()
    expect(within(squat).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
    await go('#/')
    expect(await screen.findByRole('region', { name: 'Exercise details' })).toHaveTextContent('No exercise open')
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
    const list = (await screen.findAllByRole('region'))[0].parentElement!.parentElement!
    expect(selected()).toBe('Recents')
    swipe(list, 300, 380) // right at the start: nothing before Recents
    expect(selected()).toBe('Recents')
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
    const list = (await screen.findAllByRole('region'))[0].parentElement!.parentElement!
    swipe(list, 400, 300, 120) // scrolling the list
    swipe(list, 400, 360) // too short
    swipe(list, 10, 200) // from the left edge
    swipe(list, window.innerWidth - 5, 600) // from the right edge
    expect(selected()).toBe('Recents')
  })
})

describe('workout splits', () => {
  it('picks the split in Settings; its chips filter by push/pull/legs, upper/lower and Arnold as well as body part', async () => {
    await history()
    await pastSet('seed:bench-press', 4, 135, 8)
    render(<App />)
    await screen.findByRole('link', { name: /^Barbell Curl/ })
    // The home header has chips only; the split lives in Settings.
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
    fireEvent.change(await screen.findByRole('combobox', { name: 'Workout split' }), { target: { value: 'ppl' } })
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))

    expect(await screen.findByRole('radio', { name: 'Full body' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Recents' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Push' }))
    expect(await screen.findByRole('region', { name: 'Chest' })).toHaveTextContent('Bench Press')
    expect(screen.getByRole('region', { name: 'Arms' })).toHaveTextContent('Triceps Pushdown')
    expect(screen.queryByText('Barbell Curl')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Not tried yet' })).toHaveTextContent('Iso-Lateral Chest Press')

    act(() => useUI.getState().setSplit('upperLower'))
    fireEvent.click(await screen.findByRole('radio', { name: 'Lower' }))
    expect(await screen.findByRole('region', { name: 'Legs' })).toHaveTextContent('Back Squat')

    act(() => useUI.getState().setSplit('arnold'))
    fireEvent.click(await screen.findByRole('radio', { name: 'Shoulders & Arms' }))
    expect(await screen.findByRole('region', { name: 'Arms' })).toHaveTextContent('Barbell Curl')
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
