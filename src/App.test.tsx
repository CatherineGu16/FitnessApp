import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { db } from './db/db'
import * as repo from './db/repo'

/** End-to-end smoke tests of the main gym flow, in jsdom. */
beforeEach(async () => {
  await db.delete()
  await db.open()
  window.location.hash = '#/'
})

const go = async (hash: string) => {
  await act(async () => {
    window.location.hash = hash
  })
}

/** Seed a finished past session so "last time" data exists. */
async function pastArmsDay() {
  await repo.logSet({ exerciseId: 'seed:barbell-curl', reps: 10, weight: 50, unit: 'lb' })
  await repo.logSet({ exerciseId: 'seed:barbell-curl', reps: 9, weight: 50, unit: 'lb' })
  await repo.logSet({ exerciseId: 'seed:tricep-pushdown', reps: 12, weight: 60, unit: 'lb' })
  await repo.finishSession((await repo.getActiveSession())!.id)
}

describe('home / session', () => {
  it('shows last time by area and adds an exercise to a new session in one tap', async () => {
    await pastArmsDay()
    render(<App />)
    const arms = (await screen.findByText('Arms')).closest('section')!
    expect(within(arms).getByText('50 lb × 10, 9')).toBeInTheDocument()

    fireEvent.click(within(arms).getByText('Barbell Curl'))
    // Session started, card open with last + best, prefilled from the last set.
    expect(await screen.findByRole('button', { name: 'Log set 1' })).toBeInTheDocument()
    expect(screen.getByText('Personal best')).toBeInTheDocument()
    expect(screen.getByLabelText('lb')).toHaveValue(50)
    expect(screen.getByLabelText('Reps')).toHaveValue(9)
    expect((await repo.getActiveSession())?.exerciseOrder).toEqual(['seed:barbell-curl'])
  })

  it('copies the previous set into the next one', async () => {
    await pastArmsDay()
    render(<App />)
    fireEvent.click(within((await screen.findByText('Arms')).closest('section')!).getByText('Barbell Curl'))
    await screen.findByRole('button', { name: 'Log set 1' })
    fireEvent.change(screen.getByLabelText('lb'), { target: { value: '55' } })
    fireEvent.change(screen.getByLabelText('Reps'), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log set 1' }))
    expect(await screen.findByRole('button', { name: 'Log set 2' })).toBeInTheDocument()
    expect(screen.getByLabelText('lb')).toHaveValue(55)
    expect(screen.getByLabelText('Reps')).toHaveValue(8)
    expect(screen.getByRole('button', { name: 'Edit set 1' })).toHaveTextContent('55 lb × 8')
  })

  it('"Do again" adds every exercise from that area', async () => {
    await pastArmsDay()
    render(<App />)
    fireEvent.click(within((await screen.findByText('Arms')).closest('section')!).getByText('Do again'))
    await screen.findByRole('button', { name: /Log set/ })
    expect((await repo.getActiveSession())?.exerciseOrder).toEqual(['seed:barbell-curl', 'seed:tricep-pushdown'])
  })

  it('add-exercise search lists exercises done before first, with last and best', async () => {
    await pastArmsDay()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /Start session/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Search exercises'), { target: { value: 'curl' } })
    const rows = within(dialog).getAllByRole('button').filter((b) => /Curl|Pushdown/.test(b.textContent ?? ''))
    expect(rows[0]).toHaveTextContent('Barbell Curl')
    expect(rows[0]).toHaveTextContent('Best 50 lb × 10')
    expect(within(dialog).getByText('Not done yet')).toBeInTheDocument()
  })
})

describe('other screens', () => {
  it('lists exercises grouped by body part and switches to push/pull', async () => {
    render(<App />)
    await go('#/exercises')
    expect(await screen.findByText('Bench Press')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Chest/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Push / Pull' }))
    expect(await screen.findByRole('button', { name: /^Pull/ })).toBeInTheDocument()
    expect((await repo.getSettings()).groupingMode).toBe('movement')
  })

  it('searches by alias', async () => {
    render(<App />)
    await go('#/exercises')
    await screen.findByText('Bench Press')
    fireEvent.change(screen.getByLabelText('Search exercises'), { target: { value: 'rdl' } })
    expect(await screen.findByText('Romanian Deadlift')).toBeInTheDocument()
    expect(screen.queryByText('Bench Press')).not.toBeInTheDocument()
  })

  it('exercise page logs a set and suggests one more rep next time', async () => {
    render(<App />)
    await go('#/exercises/seed%3Abench-press')
    await screen.findByRole('button', { name: 'Log set' })
    fireEvent.change(screen.getByLabelText('lb'), { target: { value: '135' } })
    fireEvent.change(screen.getByLabelText('Reps'), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }))
    await screen.findByText('This session')
    await act(async () => {
      await repo.finishSession((await repo.getActiveSession())!.id)
    })
    await go('#/exercises')
    await go('#/exercises/seed%3Abench-press')
    const startCard = (await screen.findByText('Start with')).parentElement!
    expect(await within(startCard).findByText('135 lb × 9')).toBeInTheDocument()
  })

  it('renders settings with lb default and the GitHub connect form', async () => {
    render(<App />)
    await go('#/settings')
    expect(await screen.findByRole('radio', { name: 'lb' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByPlaceholderText(/Fine-grained token/)).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled()
  })
})
