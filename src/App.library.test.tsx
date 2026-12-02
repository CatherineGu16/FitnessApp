import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { db } from './db/db'
import { resetApp, go } from './test/app'

/** End-to-end tests of exercise details and editing: muscles and equipment. */
beforeEach(resetApp)

describe('muscles and equipment', () => {
  it('shows the general group, equipment and the specific muscles in the details', async () => {
    await go('#/exercises/seed%3Alat-pulldown')
    render(<App />)
    const flyout = await screen.findByRole('dialog', { name: 'Lat Pulldown' })
    const muscles = await within(flyout).findByRole('region', { name: 'Muscles' })
    expect(muscles).toHaveTextContent('Back · Cable · Pull')
    expect(muscles).toHaveTextContent('Target: Latissimus dorsi (lats)')
    expect(muscles).toHaveTextContent('Also works: Biceps brachii')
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
