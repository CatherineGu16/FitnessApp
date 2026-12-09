import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { db } from './db/db'
import * as repo from './db/repo'
import { go, resetApp } from './test/app'

/** End-to-end tests of exercise details and editing: muscles, equipment, merging. */
beforeEach(resetApp)

describe('muscles and equipment', () => {
  it('shows the general group and equipment under the title, and the muscles at the bottom', async () => {
    await go('#/exercises/seed%3Alat-pulldown')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Lat Pulldown' })
    expect(await within(flyout).findByText('Back · Cable · Pull')).toBeInTheDocument()
    const about = within(flyout).getByRole('region', { name: 'About this exercise' })
    expect(about).toHaveTextContent('Target: Latissimus dorsi (lats)')
    expect(about).toHaveTextContent('Also works: Biceps brachii')
    // The muscles come after the history, out of the way of logging.
    const history = within(flyout).getByRole('heading', { name: 'History' })
    expect(history.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('edits muscles with a searchable dropdown and removable chips that toggle target', async () => {
    await go('#/exercises/seed%3Ahip-adductor')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Hip Adductor' })
    fireEvent.click(await within(flyout).findByRole('button', { name: 'Edit exercise' }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit exercise' })
    const options = () => within(within(sheet).getByRole('listbox', { name: 'Muscles' })).getAllByRole('option')
    const chips = () => within(within(sheet).getByRole('list', { name: 'Muscles worked' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(chips()).toEqual(['Adductors (inner thigh)Target'])

    // Type to filter, then Enter adds the highlighted muscle as "also works" (there's already a target).
    const box = within(sheet).getByRole('combobox', { name: 'Add a muscle' })
    fireEvent.change(box, { target: { value: 'max' } })
    expect(options().map((o) => o.textContent)).toEqual(['Gluteus maximus'])
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(chips()).toEqual(['Adductors (inner thigh)Target', 'Gluteus maximusAlso works'])
    expect(box).toHaveValue('')

    // Added muscles leave the list; Esc closes the list without closing the sheet.
    fireEvent.change(box, { target: { value: 'glute' } })
    expect(options().map((o) => o.textContent)).toEqual(['Gluteus medius'])
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(within(sheet).queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Edit exercise' })).toBeInTheDocument()

    // Toggle the target off, then the next muscle added becomes the target.
    fireEvent.click(within(sheet).getByRole('button', { name: /^Adductors \(inner thigh\): target/ }))
    fireEvent.change(box, { target: { value: 'gluteus med' } })
    fireEvent.click(options().find((o) => o.textContent === 'Gluteus medius')!)
    expect(chips()).toEqual(['Gluteus mediusTarget', 'Gluteus maximusAlso works', 'Adductors (inner thigh)Also works'])

    // Remove with ×, and Backspace in the empty field removes the last chip.
    fireEvent.change(box, { target: { value: 'soleus' } })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'Enter' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Remove Soleus (lower calf)' }))
    fireEvent.change(box, { target: { value: 'calf' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    fireEvent.keyDown(box, { key: 'Backspace' })
    expect(chips()).toHaveLength(3)

    fireEvent.change(within(sheet).getByRole('combobox', { name: /Equipment/ }), { target: { value: 'cable' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(async () =>
      expect(await db.exercises.get('seed:hip-adductor')).toMatchObject({ equipment: 'cable', muscles: { target: ['gluteMed'], secondary: ['gluteMax', 'adductors'] } }),
    )
  })
})

describe('merging a custom exercise into the library', () => {
  it('suggests the library match, moves the sets there and removes the custom exercise', async () => {
    const ex = await repo.createExercise({ name: 'Lat Pull Down', subGroup: 'back', movement: 'pull' })
    await db.sets.bulkAdd([
      { id: 'c1', exerciseId: ex.id, performedAt: Date.now() - 3 * 864e5, reps: 10, weight: 100, unit: 'lb', updatedAt: 1, deleted: false },
      { id: 'c2', exerciseId: ex.id, performedAt: Date.now() - 3 * 864e5 + 1, reps: 9, weight: 100, unit: 'lb', updatedAt: 1, deleted: false },
    ])
    await go(`#/exercises/${encodeURIComponent(ex.id)}`)
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Lat Pull Down' })
    fireEvent.click(await within(flyout).findByRole('button', { name: 'Edit exercise' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit exercise' })).getByRole('button', { name: /Merge it into the library exercise/ }))

    const sheet = await screen.findByRole('dialog', { name: 'Merge Lat Pull Down' })
    const suggested = within(await within(sheet).findByRole('list', { name: 'Library exercises' })).getAllByRole('button')
    expect(suggested[0]).toHaveTextContent('Lat Pulldown')
    fireEvent.click(suggested[0])
    expect(within(sheet).getByText(/Move 2 sets from/)).toHaveTextContent('Move 2 sets from Lat Pull Down to Lat Pulldown and remove Lat Pull Down?')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Merge into Lat Pulldown' }))

    // Lands on the library exercise, with the history that moved.
    const target = await screen.findByRole('dialog', { name: 'Lat Pulldown' })
    expect(await within(target).findByRole('button', { name: /^Edit 100 lb × 10 on/ })).toBeInTheDocument()
    expect(await screen.findByText('Moved 2 sets to Lat Pulldown')).toBeInTheDocument()
    expect((await db.exercises.get(ex.id))?.deleted).toBe(true)
  })

  it('warns when the library exercise measures sets differently, and blocks timed ↔ reps', async () => {
    const ex = await repo.createExercise({ name: 'Weighted Pullups', subGroup: 'back', movement: 'pull' })
    await go('#/settings')
    render(<App />)
    const mine = await screen.findByRole('region', { name: 'Added by you' })
    fireEvent.click(within(mine).getByRole('button', { name: /Weighted Pullups/ }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit exercise' })).getByRole('button', { name: /Merge it into the library exercise/ }))
    const sheet = await screen.findByRole('dialog', { name: `Merge ${ex.name}` })

    fireEvent.change(await within(sheet).findByLabelText('Search the library'), { target: { value: 'pull-up' } })
    fireEvent.click(within(await within(sheet).findByRole('list', { name: 'Library exercises' })).getByRole('button', { name: /^Pull-Up/ }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Pull-Up is bodyweight, so the weights you logged will count as weight added to your bodyweight.')
    expect(within(sheet).getByRole('button', { name: 'Merge into Pull-Up' })).toBeEnabled()

    fireEvent.click(within(sheet).getByRole('button', { name: 'Back' }))
    fireEvent.change(within(sheet).getByLabelText('Search the library'), { target: { value: 'plank' } })
    fireEvent.click(within(within(sheet).getByRole('list', { name: 'Library exercises' })).getByRole('button', { name: /^Plank/ }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent("Can't merge")
    expect(within(sheet).getByRole('button', { name: 'Merge into Plank' })).toBeDisabled()
  })
})

describe('deleting an exercise', () => {
  it('deletes in one tap, goes back to the list and offers Undo', async () => {
    const ex = await repo.createExercise({ name: 'Mystery Machine', subGroup: 'back', movement: 'pull' })
    const ask = vi.spyOn(window, 'confirm')
    try {
      await go(`#/exercises/${encodeURIComponent(ex.id)}`)
      render(<App />)
      const flyout = await screen.findByRole('dialog', { name: 'Mystery Machine' })
      fireEvent.click(await within(flyout).findByRole('button', { name: 'Edit exercise' }))
      fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit exercise' })).getByRole('button', { name: 'Delete' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(ask).not.toHaveBeenCalled()
      expect(window.location.hash).toBe('#/')
      expect((await db.exercises.get(ex.id))?.deleted).toBe(true)

      const notice = (await screen.findAllByRole('status')).find((t) => t.textContent?.includes('Deleted Mystery Machine'))!
      fireEvent.click(within(notice).getByRole('button', { name: 'Undo' }))
      await waitFor(async () => expect((await db.exercises.get(ex.id))?.deleted).toBe(false))
    } finally {
      ask.mockRestore()
    }
  })
})

