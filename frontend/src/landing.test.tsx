import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it } from 'vitest'
import { demoPortfolio } from './api'
import Landing from './Landing'

afterEach(cleanup)

it('part des écarts réels du dossier de démonstration, puis recalcule avec les seuils du contrat', async () => {
  const data = await demoPortfolio()
  render(<MemoryRouter><Landing data={data} home="/cockpit" tools={null}/></MemoryRouter>)
  const [price, quantity, late] = data.report.findings.map(f => f.deltas)
  const field = (label: string) => screen.getByLabelText<HTMLInputElement>(new RegExp(label))
  const shown = (label: string) => field(label).closest('label')!.querySelector('span')!.textContent
  expect(field('Prix facturé').value).toBe(String(Number(price.invoiced_unit_price)))
  expect(field('Quantité facturée').value).toBe(quantity.invoiced_quantity)
  expect(field('Retard').value).toBe(late.delay_days)
  expect(shown('Prix facturé')).toBe('+5,04 %refusé, plafond 3 %')
  expect(shown('Quantité facturée')).toBe('+10refusé, tolérance 5 %')
  expect(shown('Retard')).toBe('+5 jourspénalité de 2,5 %')

  fireEvent.change(field('Quantité facturée'), { target: { value: '104' } })
  expect(shown('Quantité facturée')).toBe('+4admis, tolérance 5 %')
  fireEvent.click(screen.getByRole('button', { name: 'Tout remettre d’accord' }))
  expect(['Prix facturé', 'Quantité facturée', 'Retard'].map(shown)).toEqual(['Concorde', 'Concorde', 'Concorde'])
})
it('ouvre la preuve de l’écart choisi et range à part ce qui concorde', async () => {
  render(<MemoryRouter><Landing data={await demoPortfolio()} home="/cockpit" tools={null}/></MemoryRouter>)
  const proof = (name: RegExp) => screen.getByRole('region', { name }).textContent
  expect(screen.getByRole('heading', { name: '3 écarts trouvés' })).toBeTruthy()
  expect(proof(/^Prix/)).toContain('Article 4.2')
  expect(proof(/^Date de livraison/)).not.toContain('Article')
  fireEvent.click(screen.getByRole('button', { name: /Date de livraison/ }))
  expect(proof(/^Date de livraison/)).toContain('5 jours')
  expect(proof(/^Date de livraison/)).toContain('Article 8.1')
  expect(screen.getByText(/contrôles? sans écart/)).toBeTruthy()
})
