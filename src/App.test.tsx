import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { db } from './db/db'
import * as repo from './db/repo'

/** End-to-end smoke test of the main gym flow, in jsdom. */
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

describe('app', () => {
  it('lists exercises grouped by body part and switches to push/pull', async () => {
    render(<App />)
    expect(await screen.findByText('Bench Press')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Chest/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Push / Pull' }))
    expect(await screen.findByRole('button', { name: /^Pull/ })).toBeInTheDocument()
    expect((await repo.getSettings()).groupingMode).toBe('movement')
  })

  it('searches by alias', async () => {
    render(<App />)
    await screen.findByText('Bench Press')
    fireEvent.change(screen.getByLabelText('Search exercises'), { target: { value: 'rdl' } })
    expect(await screen.findByText('Romanian Deadlift')).toBeInTheDocument()
    expect(screen.queryByText('Bench Press')).not.toBeInTheDocument()
  })

  it('logs a set, auto-starts a session, and shows Last/Start next time', async () => {
    render(<App />)
    await go('#/exercises/seed%3Abench-press')
    await screen.findByRole('button', { name: 'Log set' })
    fireEvent.change(screen.getByLabelText('lb'), { target: { value: '135' } })
    fireEvent.change(screen.getByLabelText('Reps'), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }))

    const list = await screen.findByText('This session')
    expect(list).toBeInTheDocument()
    expect(await screen.findAllByText('135 lb × 8')).not.toHaveLength(0)
    const active = await repo.getActiveSession()
    expect(active?.exerciseOrder).toEqual(['seed:bench-press'])
    expect(await repo.pendingChangeCount()).toBe(2)

    // Finish, then the next visit suggests one more rep.
    await act(async () => {
      await repo.finishSession(active!.id)
    })
    await go('#/')
    await go('#/exercises/seed%3Abench-press')
    const startCard = (await screen.findByText('Start with')).parentElement!
    expect(await within(startCard).findByText('135 lb × 9')).toBeInTheDocument()
  })

  it('shows the active session and its sets on the Session tab', async () => {
    await repo.logSet({ exerciseId: 'seed:pull-up', reps: 10, weight: 0, unit: 'lb' })
    render(<App />)
    await go('#/session')
    expect(await screen.findByText('Pull-Up')).toBeInTheDocument()
    expect(await screen.findByText('BW × 10')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument()
  })

  it('renders settings with lb default and the GitHub connect form', async () => {
    render(<App />)
    await go('#/settings')
    expect(await screen.findByRole('radio', { name: 'lb' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByPlaceholderText(/Fine-grained token/)).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled()
  })
})
